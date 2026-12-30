import { createServer } from 'node:http';

import { AuthenticationV1Api, KubeConfig } from '@kubernetes/client-node';
import { describe, expect, it, vi } from 'vitest';

import { createTokenReviewer } from './token-review';

const username = 'system:serviceaccount:telli-stage:telli-admin-stage';
const token = 'projected-test-token';
const createTokenReview = () => vi.fn<AuthenticationV1Api['createTokenReview']>();

describe('TokenReview', () => {
  it('submits the token with the dedicated audience through the Kubernetes SDK', async () => {
    const review = createTokenReview().mockResolvedValue({
      spec: { token, audiences: ['bifrost-sync'] },
      status: { authenticated: true, user: { username }, audiences: ['bifrost-sync'] },
    });
    expect(await createTokenReviewer({ createTokenReview: review }, username)(token)).toBe(true);
    expect(review).toHaveBeenCalledExactlyOnceWith(
      {
        body: {
          apiVersion: 'authentication.k8s.io/v1',
          kind: 'TokenReview',
          spec: { token, audiences: ['bifrost-sync'] },
        },
      },
      expect.objectContaining({ middleware: expect.any(Array), middlewareMergeStrategy: 'append' }),
    );
  });

  it.each([
    { authenticated: false },
    { authenticated: false, error: token },
    { authenticated: true, user: { username }, audiences: ['bifrost-sync'], error: token },
    {
      authenticated: true,
      user: { username: 'system:serviceaccount:telli-stage:other' },
      audiences: ['bifrost-sync'],
    },
    {
      authenticated: true,
      user: { username: 'system:serviceaccount:telli-prod:telli-admin-stage' },
      audiences: ['bifrost-sync'],
    },
    { authenticated: true, user: { username }, audiences: ['kubernetes'] },
    { authenticated: true, user: { username } },
    { authenticated: true, audiences: ['bifrost-sync'] },
  ])('rejects an unauthenticated or unexpected identity/audience: %j', async (status) => {
    const review = createTokenReview().mockResolvedValue({ spec: { token }, status });
    expect(await createTokenReviewer({ createTokenReview: review }, username)(token)).toBe(false);
  });

  it.each([{}])(
    'rejects unusable review results without forwarding response data',
    async (response) => {
      const review = createTokenReview().mockResolvedValue({ spec: { token }, ...response });
      await expect(
        createTokenReviewer({ createTokenReview: review }, username)(token),
      ).rejects.toThrow('TokenReview unavailable');
    },
  );

  it('propagates SDK failure to the HTTP authentication error handler', async () => {
    const review = createTokenReview().mockRejectedValue(new Error('API unavailable'));
    await expect(
      createTokenReviewer({ createTokenReview: review }, username)(token),
    ).rejects.toThrow('API unavailable');
  });

  it('aborts a stalled SDK request at its deadline', async () => {
    const received = Promise.withResolvers<void>();
    const disconnected = Promise.withResolvers<void>();
    const server = createServer((_request, response) => {
      received.resolve();
      response.on('close', () => disconnected.resolve());
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('missing test address');
      const config = new KubeConfig();
      config.loadFromOptions({
        clusters: [
          { name: 'test', server: `http://127.0.0.1:${address.port}`, skipTLSVerify: true },
        ],
        users: [{ name: 'test' }],
        contexts: [{ name: 'test', cluster: 'test', user: 'test' }],
        currentContext: 'test',
      });
      const result = createTokenReviewer(
        config.makeApiClient(AuthenticationV1Api),
        username,
        200,
      )(token);
      await expect(result).rejects.toThrow(/timeout|aborted/i);
      await received.promise;
      await disconnected.promise;
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
