import { readFile } from 'node:fs/promises';

import type { SyncRequest } from '@ais-chat/api-database/bifrost-provider-sync/contract';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { z } from 'zod';

import { type BifrostTarget, syncAll } from '../src/bifrost-sync-core';

let container: StartedTestContainer;
let target: BifrostTarget;

const providersSchema = z.object({ providers: z.array(z.object({ name: z.string() })) });
const keysSchema = z.object({
  keys: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      models: z.array(z.string()),
      weight: z.number(),
    }),
  ),
});
const virtualKeysSchema = z.object({
  virtual_keys: z.array(
    z.object({
      id: z.string(),
      provider_configs: z.array(
        z.object({
          provider: z.string(),
          allowed_models: z.array(z.string()),
          allow_all_keys: z.boolean(),
        }),
      ),
    }),
  ),
});

async function get(path: string): Promise<unknown> {
  const response = await fetch(new URL(path, target.baseUrl), {
    headers: {
      Authorization: `Basic ${Buffer.from(`${target.username}:${target.password}`).toString('base64')}`,
    },
    signal: AbortSignal.timeout(10_000),
  });
  expect(response.status).toBe(200);
  return response.json();
}

const provider = (name = 'openai', models = ['test-model']): SyncRequest['providers'][number] => ({
  provider: name,
  keys: [{ name: `${name}-integration-key`, value: 'sk-test-integration-only', models, weight: 1 }],
});

beforeAll(async () => {
  // Follow the local Compose image version instead of maintaining another Bifrost pin.
  const compose = await readFile(
    new URL('../../../devops/docker/docker-compose.local.yml', import.meta.url),
    'utf8',
  );
  const image = compose.match(/image: (ghcr\.io\/maximhq\/bifrost:\S+)/)?.[1];
  if (!image) throw new Error('Bifrost image missing from local Compose');
  const config = z
    .looseObject({ framework: z.looseObject({ pricing: z.looseObject({}) }) })
    .parse(
      JSON.parse(
        await readFile(
          new URL('../../../devops/docker/bifrost/config.json', import.meta.url),
          'utf8',
        ),
      ),
    );
  // Bifrost loads public catalogs on startup, even when periodic refresh is disabled.
  const catalogs = {
    'pricing.json': { 'test-model': { provider: 'openai', mode: 'chat', input_cost_per_token: 0 } },
    'parameters.json': { 'test-model': { supports_reasoning: false } },
    'mcp-library.json': { servers: [] },
  };
  Object.assign(config.framework.pricing, {
    pricing_url: 'file:///app/data/pricing.json',
    model_parameters_url: 'file:///app/data/parameters.json',
    mcp_library_url: 'file:///app/data/mcp-library.json',
  });
  container = await new GenericContainer(image)
    .withEnvironment({
      BIFROST_ADMIN_USERNAME: 'admin',
      BIFROST_ADMIN_PASSWORD: 'integration-password',
      BIFROST_API_KEY: 'sk-bf-integration-test-key',
    })
    .withCopyContentToContainer(
      Object.entries({ 'config.json': config, ...catalogs }).map(([name, content]) => ({
        content: JSON.stringify(content),
        target: `/app/data/${name}`,
      })),
    )
    .withExposedPorts(8080)
    .withWaitStrategy(Wait.forHttp('/health', 8080))
    .withStartupTimeout(90_000)
    .start();
  target = {
    baseUrl: `http://${container.getHost()}:${container.getMappedPort(8080)}`,
    username: 'admin',
    password: 'integration-password',
  };
});

afterAll(async () => {
  await container?.stop();
});
beforeEach(async () => {
  expect(await syncAll(target, [])).toEqual([]);
});

test('creates and updates provider keys without duplicating their IDs', async () => {
  expect(await syncAll(target, [provider()])).toEqual([]);
  const before = keysSchema.parse(await get('/api/providers/openai/keys')).keys;
  expect(before).toHaveLength(1);
  expect(before[0]).toMatchObject({
    name: 'openai-integration-key',
    models: ['test-model'],
    weight: 1,
  });

  const desired = provider('openai', ['updated-model']);
  desired.keys[0]!.value = 'sk-test-updated-integration-only';
  desired.keys[0]!.weight = 2;
  expect(await syncAll(target, [desired])).toEqual([]);
  const after = keysSchema.parse(await get('/api/providers/openai/keys')).keys;
  expect(after).toHaveLength(1);
  expect(after[0]).toMatchObject({ id: before[0]!.id, models: ['updated-model'], weight: 2 });

  // Restart real Bifrost to check that the writes persist, not just its in-memory view.
  await container.restart();
  target.baseUrl = `http://${container.getHost()}:${container.getMappedPort(8080)}`;
  expect(keysSchema.parse(await get('/api/providers/openai/keys')).keys).toEqual(after);
});

test('deletes stale providers and accepts an empty desired config', async () => {
  expect(await syncAll(target, [provider(), provider('mistral')])).toEqual([]);
  expect(await syncAll(target, [provider()])).toEqual([]);
  expect(providersSchema.parse(await get('/api/providers')).providers.map((p) => p.name)).toEqual([
    'openai',
  ]);
  expect(await syncAll(target, [])).toEqual([]);
  expect(providersSchema.parse(await get('/api/providers')).providers).toEqual([]);
});

test('updates virtual-key access to the desired providers and models', async () => {
  expect(await syncAll(target, [provider(), provider('mistral', ['other-model'])])).toEqual([]);
  const virtualKeys = virtualKeysSchema.parse(
    await get('/api/governance/virtual-keys'),
  ).virtual_keys;
  expect(virtualKeys).toHaveLength(1);
  expect(virtualKeys[0]!.provider_configs).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        provider: 'openai',
        allowed_models: ['test-model'],
        allow_all_keys: true,
      }),
      expect.objectContaining({
        provider: 'mistral',
        allowed_models: ['other-model'],
        allow_all_keys: true,
      }),
    ]),
  );
  expect(await syncAll(target, [provider('openai', ['updated-model'])])).toEqual([]);
  expect(
    virtualKeysSchema.parse(await get('/api/governance/virtual-keys')).virtual_keys[0]!
      .provider_configs,
  ).toEqual([expect.objectContaining({ provider: 'openai', allowed_models: ['updated-model'] })]);
});
