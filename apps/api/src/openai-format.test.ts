import fastify from 'fastify';
import { describe, expect, it } from 'vitest';

import { registerOpenAIErrorFormat, toOpenAIError } from './openai-format';

describe('toOpenAIError', () => {
  it.each([
    [
      400,
      { error: 'Bad request', details: 'model: Required' },
      'Bad request: model: Required',
      'invalid_request_error',
      null,
    ],
    [
      401,
      { error: 'No Bearer token found.' },
      'No Bearer token found.',
      'authentication_error',
      'invalid_api_key',
    ],
    [
      404,
      { message: 'Route GET:/v1/x not found', error: 'Not Found', statusCode: 404 },
      'Route GET:/v1/x not found',
      'not_found_error',
      null,
    ],
    [
      429,
      { error: 'You have reached the price limit' },
      'You have reached the price limit',
      'insufficient_quota',
      'insufficient_quota',
    ],
    [
      429,
      { error: 'The provider is currently rate limited. Please try again later.' },
      'The provider is currently rate limited. Please try again later.',
      'rate_limit_error',
      'rate_limit_exceeded',
    ],
    [
      500,
      { error: 'An error occurred', details: 'boom' },
      'An error occurred: boom',
      'server_error',
      null,
    ],
  ])('maps a %i error', (status, body, message, type, code) => {
    expect(toOpenAIError(status, body)).toEqual({ error: { message, type, code, param: null } });
  });
});

describe('registerOpenAIErrorFormat', () => {
  async function createApp() {
    const app = fastify();
    registerOpenAIErrorFormat(app);
    app.get('/fail', (_request, reply) => reply.status(400).send({ error: 'Bad request' }));
    app.get('/ok', () => ({ error: 'not an error response' }));
    await app.ready();
    return app;
  }

  it('keeps the existing error format without the header', async () => {
    const app = await createApp();
    const response = await app.inject({ url: '/fail' });

    expect(response.json()).toEqual({ error: 'Bad request' });
  });

  it('returns OpenAI errors, including Fastify not-found errors, with the header', async () => {
    const app = await createApp();
    const headers = { 'X-API-Format': 'openai' };

    const failed = await app.inject({ url: '/fail', headers });
    const notFound = await app.inject({ url: '/missing', headers });
    const ok = await app.inject({ url: '/ok', headers });

    expect(failed.statusCode).toBe(400);
    expect(failed.json()).toEqual({
      error: { message: 'Bad request', type: 'invalid_request_error', code: null, param: null },
    });
    expect(notFound.json()).toMatchObject({ error: { type: 'not_found_error' } });
    expect(ok.json()).toEqual({ error: 'not an error response' });
  });
});
