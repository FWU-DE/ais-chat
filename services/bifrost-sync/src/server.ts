import { createHash, timingSafeEqual } from 'node:crypto';

import {
  parseSyncRequest,
  syncPhaseSchema,
} from '@ais-chat/api-database/bifrost-provider-sync/contract';
import fastify, { type FastifyInstance } from 'fastify';

import type { Logger, Orchestrator } from './orchestrator';
import { ConflictError } from './types';

export type ServerOptions =
  { token: string } | { reviewToken: (token: string) => Promise<boolean> };

// Providers with keys and models stay far below this. The cap bounds memory per request.
const BODY_LIMIT_BYTES = 10 * 1024 * 1024;

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Compares digests, so the comparison takes the same time for every input length. */
export function isValidToken(header: string | undefined, token: string): boolean {
  const given = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  return timingSafeEqual(digest(given), digest(token));
}

/**
 * Requests carry provider keys in clear text. No code path here logs bodies, headers or
 * parser error messages (Fastify's JSON error echoes a snippet of the body).
 */
export function createServer(
  orchestrator: Orchestrator,
  options: ServerOptions,
  log?: Pick<Logger, 'error'>,
): FastifyInstance {
  const app = fastify({ logger: false, bodyLimit: BODY_LIMIT_BYTES });

  app.setErrorHandler((error: { statusCode?: number; code?: string }, _request, reply) => {
    if (error instanceof ConflictError) {
      return reply.code(409).send({ error: error.message, ...error.details });
    }
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
      return reply.code(413).send({ error: 'body too large' });
    }
    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(400).send({ error: 'invalid request' });
    }
    return reply.code(500).send({ error: 'internal error' });
  });

  app.get('/healthz', () => ({ status: 'ok' }));

  app.addHook('preHandler', async (request, reply) => {
    if (request.url === '/healthz') return;
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
    let authenticated: boolean;
    try {
      authenticated =
        token.length > 0 &&
        ('reviewToken' in options
          ? await options.reviewToken(token)
          : isValidToken(header, options.token));
    } catch (error) {
      // Select diagnostics explicitly: Kubernetes errors may contain tokens or response bodies.
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      const httpStatus = typeof code === 'number' && code >= 400 && code <= 599 ? code : undefined;
      const category =
        error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'review-unavailable';
      log?.error(
        { category, ...(httpStatus === undefined ? {} : { httpStatus }) },
        'Bifrost sync authentication failed',
      );
      if (reply.raw.destroyed) return reply.hijack();
      return reply.code(503).send({ error: 'authentication unavailable' });
    }
    if (reply.raw.destroyed) return reply.hijack();
    if (!authenticated) {
      return reply.code(401).send({ error: 'unauthorized' });
    }
  });

  app.post('/v1/syncs', async (request, reply) => {
    const parsed = parseSyncRequest(request.body);
    if (!parsed.ok)
      return reply.code(422).send({ error: 'invalid request', issues: parsed.issues });
    const started = await orchestrator.start(parsed.request);
    return reply.code('unchanged' in started ? 200 : 202).send(started);
  });

  app.get('/v1/status', () => orchestrator.status());

  app.post('/v1/syncs/check', (request, reply) => {
    const parsed = parseSyncRequest(request.body);
    if (!parsed.ok)
      return reply.code(422).send({ error: 'invalid request', issues: parsed.issues });
    return orchestrator.check(parsed.request.providers);
  });

  app.get('/metrics', (_request, reply) => {
    const state = orchestrator.metrics();
    const lines = [
      '# TYPE bifrost_sync_phase gauge',
      ...syncPhaseSchema.options.map(
        (p) => `bifrost_sync_phase{phase="${p}"} ${state.phase === p ? 1 : 0}`,
      ),
    ];
    if (state.lastSuccessAt) {
      lines.push(
        '# TYPE bifrost_sync_last_success_timestamp_seconds gauge',
        `bifrost_sync_last_success_timestamp_seconds ${Math.floor(Date.parse(state.lastSuccessAt) / 1000)}`,
      );
    }
    return reply.type('text/plain; version=0.0.4').send(`${lines.join('\n')}\n`);
  });

  return app;
}
