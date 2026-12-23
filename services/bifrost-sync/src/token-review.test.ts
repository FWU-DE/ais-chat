import type { AuthenticationV1Api } from '@kubernetes/client-node';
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
    expect(review).toHaveBeenCalledExactlyOnceWith({
      body: {
        apiVersion: 'authentication.k8s.io/v1',
        kind: 'TokenReview',
        spec: { token, audiences: ['bifrost-sync'] },
      },
    });
  });

  it.each([
    { authenticated: false },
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

  it.each([{}, { status: { authenticated: false, error: token } }])(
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
});
