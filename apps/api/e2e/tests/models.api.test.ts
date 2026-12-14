import { expect, test } from '@playwright/test';

import { authorizationHeader } from '../utils/api';

test.describe('GET /v1/models', { tag: '@smoke' }, () => {
  test('returns 401 without authentication', async ({ request }) => {
    const response = await request.get('/v1/models');

    expect(response.status()).toBe(401);
  });

  test('returns a list of models with valid auth', async ({ request }) => {
    const response = await request.get('/v1/models', {
      headers: authorizationHeader,
    });

    expect(response.status()).toBe(200);
    const models = await response.json();
    expect(Array.isArray(models)).toBe(true);
    expect(models.length).toBeGreaterThan(0);

    // Each model should have the expected shape
    const model = models[0];
    expect(model).toHaveProperty('id');
    expect(model).toHaveProperty('name');

    // Sensitive fields should be stripped
    expect(model).not.toHaveProperty('setting');
    expect(model).not.toHaveProperty('provider');
  });

  test('returns OpenAI formats with the X-API-Format header', async ({ request }) => {
    const headers = { ...authorizationHeader, 'X-API-Format': 'openai' };

    const response = await request.get('/v1/models', { headers });
    const unauthorized = await request.get('/v1/models', { headers: { 'X-API-Format': 'openai' } });

    expect(response.status()).toBe(200);
    const list = (await response.json()) as {
      object: string;
      data: { id: string; object: string }[];
    };
    expect(list.object).toBe('list');
    expect(list.data).toContainEqual(
      expect.objectContaining({ id: 'mock-echo-1', object: 'model' }),
    );
    expect(unauthorized.status()).toBe(401);
    expect(await unauthorized.json()).toEqual({
      error: {
        message: 'No Bearer token found.',
        type: 'authentication_error',
        code: 'invalid_api_key',
        param: null,
      },
    });
  });
});
