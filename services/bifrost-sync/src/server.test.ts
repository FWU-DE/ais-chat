import { request as httpRequest } from 'node:http';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { createServer, isValidToken } from './server';
import { createHarness, type Harness, SECRET, syncRequest, TOKEN } from './test/harness';

let h: Harness;

beforeEach(async () => {
  h = await createHarness();
});
afterEach(() => h.close());

describe('authentication', () => {
  test.each([
    [Object.assign(new Error(TOKEN), { name: 'TimeoutError' }), { category: 'timeout' }],
    [
      Object.assign(new Error(TOKEN), { code: 403, body: TOKEN }),
      { category: 'review-unavailable', httpStatus: 403 },
    ],
    [new Error(TOKEN), { category: 'review-unavailable' }],
  ])('logs only safe authentication diagnostics', async (error, diagnostics) => {
    const log = { error: vi.fn() };
    const app = createServer(
      h.makeOrchestrator(),
      { reviewToken: vi.fn().mockRejectedValue(error) },
      log,
    );
    try {
      const response = await app.inject({ method: 'GET', url: '/v1/status', headers: h.auth });
      expect(response.statusCode).toBe(503);
      expect(log.error).toHaveBeenCalledExactlyOnceWith(
        diagnostics,
        'Bifrost sync authentication failed',
      );
      expect(JSON.stringify(log.error.mock.calls)).not.toContain(TOKEN);
    } finally {
      await app.close();
    }
  });
  test('does not start a sync when the caller disconnects during TokenReview', async () => {
    const review = Promise.withResolvers<boolean>();
    const reviewing = Promise.withResolvers<void>();
    const disconnected = Promise.withResolvers<void>();
    const app = createServer(h.makeOrchestrator(), {
      reviewToken: () => {
        reviewing.resolve();
        return review.promise;
      },
    });
    app.addHook('onRequest', (_request, reply, done) => {
      reply.raw.on('close', () => disconnected.resolve());
      done();
    });
    const url = await app.listen({ port: 0, host: '127.0.0.1' });
    try {
      const request = httpRequest(new URL('/v1/syncs', url), {
        method: 'POST',
        headers: { ...h.auth, 'content-type': 'application/json' },
      });
      request.on('error', () => {});
      request.end(JSON.stringify(syncRequest()));
      await reviewing.promise;
      request.destroy();
      await disconnected.promise;
      review.resolve(true);
      // A hijacked reply stops before subsequent hooks; drain the completed review turn.
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(h.sync).not.toHaveBeenCalled();
      expect(h.cluster.patches).toHaveLength(0);
    } finally {
      review.resolve(true);
      await app.close();
    }
  });
  test('uses TokenReview exclusively and sanitizes review failures', async () => {
    const reviewToken = vi.fn<(token: string) => Promise<boolean>>();
    const app = createServer(h.makeOrchestrator(), { reviewToken });
    try {
      const request = () => app.inject({ method: 'GET', url: '/v1/status', headers: h.auth });
      reviewToken.mockResolvedValueOnce(true);
      expect((await request()).statusCode).toBe(200);
      expect(reviewToken).toHaveBeenCalledWith(TOKEN);
      reviewToken.mockResolvedValueOnce(false);
      expect((await request()).statusCode).toBe(401);
      reviewToken.mockRejectedValueOnce(new Error(TOKEN));
      const unavailable = await request();
      expect(unavailable.statusCode).toBe(503);
      expect(unavailable.body).not.toContain(TOKEN);
      reviewToken.mockClear();
      expect((await app.inject({ method: 'GET', url: '/v1/status' })).statusCode).toBe(401);
      expect((await app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(200);
      expect(reviewToken).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });
  test('rejects a request without token with 401', async () => {
    const response = await h.app.inject({ method: 'GET', url: '/v1/status' });
    expect(response.statusCode).toBe(401);
  });

  test('rejects a wrong token with 401, also for POST', async () => {
    const headers = { authorization: 'Bearer wrong-token-0123456789' };
    expect((await h.app.inject({ method: 'GET', url: '/v1/status', headers })).statusCode).toBe(
      401,
    );
    const post = await h.app.inject({
      method: 'POST',
      url: '/v1/syncs',
      headers,
      payload: syncRequest(),
    });
    expect(post.statusCode).toBe(401);
    expect((await h.status()).phase).toBe('idle');
  });

  test('rejects other schemes and prefixes of the token', async () => {
    for (const authorization of [
      TOKEN,
      `Basic ${TOKEN}`,
      `Bearer ${TOKEN.slice(0, -1)}`,
      `Bearer ${TOKEN}x`,
    ]) {
      const response = await h.app.inject({
        method: 'GET',
        url: '/v1/status',
        headers: { authorization },
      });
      expect(response.statusCode).toBe(401);
    }
  });

  test('protects metrics and status', async () => {
    for (const [method, url] of [
      ['GET', '/metrics'],
      ['GET', '/v1/status'],
    ] as const) {
      expect((await h.app.inject({ method, url })).statusCode).toBe(401);
    }
  });

  test('serves /healthz without token', async () => {
    const response = await h.app.inject({ method: 'GET', url: '/healthz' });
    expect(response.statusCode).toBe(200);
  });

  test('isValidToken accepts only the exact token', () => {
    expect(isValidToken(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(isValidToken(undefined, TOKEN)).toBe(false);
    expect(isValidToken('Bearer ', TOKEN)).toBe(false);
  });
});

describe('POST /v1/syncs validation', () => {
  test('accepts an empty provider list to remove the last provider', async () => {
    const response = await h.post(syncRequest({ providers: [] }));
    expect(response.statusCode).toBe(202);
    await h.runToEnd();

    expect((await h.status()).lastRun?.result).toBe('ok');
    expect(h.sync).toHaveBeenCalledWith(expect.any(Object), []);
  });

  test.each([
    ['missing providers', {}],
    ['provider without keys', { ...syncRequest(), providers: [{ provider: 'pa' }] }],
    [
      'key without name',
      { ...syncRequest(), providers: [{ provider: 'pa', keys: [{ value: 'x' }] }] },
    ],
  ])('answers 422 for %s', async (_name, payload) => {
    const response = await h.post(payload);
    expect(response.statusCode).toBe(422);
  });

  test('does not echo request data in a validation error', async () => {
    const payload = syncRequest({
      providers: [
        { provider: 'pa', keys: [{ name: '', value: SECRET.a1, models: [], weight: 1 }] },
      ],
    });
    const response = await h.post(payload);
    expect(response.statusCode).toBe(422);
    expect(response.body).not.toContain(SECRET.a1);
  });

  test('answers 400 without echoing a malformed body', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/v1/syncs',
      headers: { ...h.auth, 'content-type': 'application/json' },
      payload: `{"providers": "${SECRET.a1}`,
    });
    expect(response.statusCode).toBe(400);
    expect(response.body).not.toContain(SECRET.a1);
  });

  test('accepts a valid request with 202 and a runId', async () => {
    const response = await h.post(syncRequest());
    expect(response.statusCode).toBe(202);
    expect(response.json().runId).toEqual(expect.any(String));
    await h.runToEnd();
  });
});

describe('GET /v1/status and /metrics', () => {
  test('reports phase, run progress and the last run', async () => {
    expect((await h.status()).phase).toBe('idle');
    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.phase).toBe('idle');
    expect(status.lastRun?.result).toBe('ok');
    expect(status.lastSyncedHash).toMatch(/^[0-9a-f]{64}$/);
  });

  test('exposes only the phase and the last success', async () => {
    await h.post(syncRequest());
    await h.runToEnd();
    const response = await h.app.inject({ method: 'GET', url: '/metrics', headers: h.auth });

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('bifrost_sync_phase{phase="idle"} 1');
    expect(response.body).toContain('bifrost_sync_phase{phase="failed"} 0');
    expect(response.body).toMatch(/bifrost_sync_last_success_timestamp_seconds \d+/);
    expect(response.body).not.toContain('runs_total');
    expect(response.body).not.toContain('duration');
  });

  test('a new service instance starts idle without previous metrics', async () => {
    h.sync.mockResolvedValue([{ provider: 'pa', step: 'provider', message: 'HTTP 500' }]);
    await h.post(syncRequest());
    await h.runToEnd();

    const fresh = h.makeOrchestrator();
    const { createServer } = await import('./server');
    const app = createServer(fresh, { token: TOKEN });
    const response = await app.inject({ method: 'GET', url: '/metrics', headers: h.auth });

    expect(response.body).toContain('bifrost_sync_phase{phase="idle"} 1');
    expect(response.body).not.toContain('bifrost_sync_last_success_timestamp_seconds');
    await app.close();
  });

  test('the status has no pod list', async () => {
    await h.post(syncRequest());
    await h.runToEnd();

    expect(JSON.stringify(await h.status())).not.toContain('pods');
  });
});
