import { describe, expect, test } from 'vitest';

import type { LlmProviderKeyWithModels } from '../../functions';
import { buildBifrostProviderConfigs } from './index';
import {
  buildBifrostNativeProviderConfig,
  buildIonosProviderConfig,
  buildOpenAiProviderConfig,
} from './providers';

function providerKey(
  overrides: Partial<LlmProviderKeyWithModels> & {
    provider: string;
    settings: LlmProviderKeyWithModels['settings'];
  },
): LlmProviderKeyWithModels {
  return {
    id: overrides.id ?? 'id-1',
    name: overrides.name ?? 'key',
    provider: overrides.provider,
    weight: overrides.weight ?? 1,
    isEnabled: overrides.isEnabled ?? true,
    createdAt: overrides.createdAt ?? new Date(),
    models: overrides.models ?? [
      {
        model: {
          id: 'model-1',
          name: 'gpt-4o',
          isDeleted: false,
          priceMetadata: { type: 'text' },
        },
        upstreamModelName: 'gpt-4o',
      },
    ],
    settings: overrides.settings,
  } as LlmProviderKeyWithModels;
}

describe('buildOpenAiProviderConfig', () => {
  test('uses the native "openai" provider for the default base URL', () => {
    const config = buildOpenAiProviderConfig(
      providerKey({
        provider: 'openai',
        settings: { apiKey: 'sk-1', baseUrl: 'https://api.openai.com/v1' },
      }),
    );

    expect(config?.provider).toBe('openai');
    expect(config?.custom_provider_config).toBeUndefined();
  });

  test('derives a custom provider id from the key name (suffixed to avoid colliding with a Bifrost built-in provider) for a non-default base URL', () => {
    const config = buildOpenAiProviderConfig(
      providerKey({
        name: 'ionos',
        provider: 'openai',
        settings: { apiKey: 'sk-1', baseUrl: 'https://ionos.example/v1' },
      }),
    );

    expect(config?.provider).toBe('ionos-custom');
    expect(config?.custom_provider_config).toEqual({
      base_provider_type: 'openai',
    });
    expect(config?.network_config?.base_url).toBe('https://ionos.example');
  });

  test('preserves a multi-segment path in the base URL, stripping only a trailing /v1', () => {
    const config = buildOpenAiProviderConfig(
      providerKey({
        name: 'acme',
        provider: 'openai',
        settings: {
          apiKey: 'sk-1',
          baseUrl: 'https://acme.example/api/v1',
        },
      }),
    );

    expect(config?.network_config?.base_url).toBe('https://acme.example/api');
  });

  test('leaves a base URL without a trailing /v1 untouched', () => {
    const config = buildOpenAiProviderConfig(
      providerKey({
        name: 'acme',
        provider: 'openai',
        settings: {
          apiKey: 'sk-1',
          baseUrl: 'https://acme.example/api',
        },
      }),
    );

    expect(config?.network_config?.base_url).toBe('https://acme.example/api');
  });
});

describe('Google gateway credentials', () => {
  function googleKey(types: Array<'safety' | 'text' | 'image' | 'embedding' | 'speech'>) {
    const key = providerKey({
      name: 'google-key',
      provider: 'google',
      settings: { projectId: 'project', location: 'region' },
    });
    key.models = types.map((type) => ({
      model: {
        ...key.models[0]!.model,
        id: `${type}-id`,
        name: `${type}-model`,
        priceMetadata: { type },
      } as LlmProviderKeyWithModels['models'][number]['model'],
      upstreamModelName: `${type}-upstream`,
    }));
    return key;
  }

  test.each(['text', 'image', 'embedding', 'speech'] as const)(
    'rejects missing gateway credentials for %s models with the key name',
    (type) => {
      expect(() => buildBifrostProviderConfigs([googleKey([type])])).toThrow(
        'Google provider key "google-key" requires authCredentials for active Bifrost models',
      );
    },
  );

  test('allows guard-only keys without inline credentials', () => {
    expect(buildBifrostProviderConfigs([googleKey(['safety'])])).toEqual([]);
  });

  test('rejects mixed guard/generation keys without gateway credentials', () => {
    expect(() => buildBifrostProviderConfigs([googleKey(['safety', 'text'])])).toThrow(
      'requires authCredentials',
    );
  });

  test('syncs only gateway mappings from a mixed key with credentials', () => {
    const key = googleKey(['safety', 'text']);
    key.settings = { ...key.settings, authCredentials: '{}' };
    const [config] = buildBifrostProviderConfigs([key]);
    expect(config?.keys[0]?.models).toEqual(['text-model']);
    expect(config?.keys[0]?.aliases).toEqual({ 'text-model': 'text-upstream' });
  });

  test('ignores deleted gateway models and disabled keys without credentials', () => {
    const deletedKey = googleKey(['safety', 'text']);
    deletedKey.models[1]!.model.isDeleted = true;
    const disabledKey = googleKey(['text']);
    disabledKey.isEnabled = false;
    expect(buildBifrostProviderConfigs([deletedKey, disabledKey])).toEqual([]);
  });

  test('rejects blank gateway credentials', () => {
    const key = googleKey(['text']);
    key.settings = { ...key.settings, authCredentials: '  ' };
    expect(() => buildBifrostProviderConfigs([key])).toThrow('requires authCredentials');
  });
});

describe('buildIonosProviderConfig', () => {
  test('keeps the literal "ionos" provider id', () => {
    const config = buildIonosProviderConfig(
      providerKey({
        name: 'ionos',
        provider: 'ionos',
        settings: { apiKey: 'sk-1', baseUrl: 'https://ionos.example/v1' },
      }),
    );

    expect(config?.provider).toBe('ionos');
    expect(config?.custom_provider_config?.base_provider_type).toBe('openai');
  });

  test('does not enable the Responses API, unlike the generic openai-compatible config', () => {
    const config = buildIonosProviderConfig(
      providerKey({
        name: 'ionos',
        provider: 'ionos',
        settings: { apiKey: 'sk-1', baseUrl: 'https://ionos.example/v1' },
      }),
    );

    expect(config?.custom_provider_config?.allowed_requests?.responses).toBe(false);
    expect(config?.custom_provider_config?.allowed_requests?.responses_stream).toBe(false);
  });

  test('strips the path from the base URL, keeping only the origin', () => {
    const config = buildIonosProviderConfig(
      providerKey({
        name: 'ionos',
        provider: 'ionos',
        settings: { apiKey: 'sk-1', baseUrl: 'https://ionos.example/v1' },
      }),
    );

    expect(config?.network_config?.base_url).toBe('https://ionos.example');
  });
});

describe('buildBifrostNativeProviderConfig', () => {
  test('registers the arbitrary provider id verbatim, with no custom_provider_config', () => {
    const config = buildBifrostNativeProviderConfig(
      providerKey({
        name: 'acme',
        provider: 'acme',
        settings: { apiKey: 'sk-1', baseUrl: 'https://acme.example/api' },
      }),
    );

    expect(config?.provider).toBe('acme');
    expect(config?.custom_provider_config).toBeUndefined();
    expect(config?.network_config?.base_url).toBe('https://acme.example/api');
  });

  test('sends an explicit empty network_config when no base URL is set, to clear a previously-configured one', () => {
    const config = buildBifrostNativeProviderConfig(
      providerKey({
        name: 'groq',
        provider: 'groq',
        settings: { apiKey: 'sk-1' },
      }),
    );

    expect(config?.network_config).toEqual({ base_url: undefined });
  });

  test('returns undefined for reserved provider names', () => {
    const config = buildBifrostNativeProviderConfig(
      providerKey({
        provider: 'openai',
        settings: { apiKey: 'sk-1', baseUrl: 'https://api.openai.com/v1' },
      }),
    );

    expect(config).toBeUndefined();
  });
});

describe('buildBifrostProviderConfigs', () => {
  test('merges two keys sharing the same arbitrary provider name', () => {
    const configs = buildBifrostProviderConfigs([
      providerKey({
        name: 'acme-1',
        provider: 'acme',
        settings: { apiKey: 'sk-1', baseUrl: 'https://acme.example/api' },
      }),
      providerKey({
        id: 'id-2',
        name: 'acme-2',
        provider: 'acme',
        settings: { apiKey: 'sk-2', baseUrl: 'https://acme.example/api' },
      }),
    ]);

    expect(configs).toHaveLength(1);
    expect(configs[0]?.provider).toBe('acme');
    expect(configs[0]?.keys).toHaveLength(2);
  });

  test('does not merge "openai"-typed keys with different base URLs', () => {
    const configs = buildBifrostProviderConfigs([
      providerKey({
        name: 'openai-main',
        provider: 'openai',
        settings: { apiKey: 'sk-1', baseUrl: 'https://api.openai.com/v1' },
      }),
      providerKey({
        name: 'ionos',
        provider: 'openai',
        settings: { apiKey: 'sk-2', baseUrl: 'https://ionos.example/v1' },
      }),
      providerKey({
        name: 'other-custom',
        provider: 'openai',
        settings: { apiKey: 'sk-3', baseUrl: 'https://other.example/v1' },
      }),
    ]);

    const providerIds = configs.map((config) => config.provider).sort();
    expect(providerIds).toEqual(['ionos-custom', 'openai', 'other-custom-custom']);
  });

  test('merges two "openai"-typed keys sharing the same custom base URL and name-derived id', () => {
    const configs = buildBifrostProviderConfigs([
      providerKey({
        name: 'ionos',
        provider: 'openai',
        settings: { apiKey: 'sk-1', baseUrl: 'https://ionos.example/v1' },
      }),
      providerKey({
        id: 'id-2',
        name: 'ionos',
        provider: 'openai',
        settings: { apiKey: 'sk-2', baseUrl: 'https://ionos.example/v1' },
      }),
    ]);

    expect(configs).toHaveLength(1);
    expect(configs[0]?.provider).toBe('ionos-custom');
    expect(configs[0]?.keys).toHaveLength(2);
  });
});

// The Bifrost sync keeps a provider's current `network_config` when the config omits it
// (`getUpdateProviderPayload`), because a PUT without it resets timeouts and retries to 0. That is
// only correct while one provider id never comes with and without `network_config`.
describe('network_config presence per provider id', () => {
  const key = (name: string, provider: string, settings: LlmProviderKeyWithModels['settings']) =>
    providerKey({ name, provider, settings });

  const keys = [
    key('az', 'azure', { apiKey: 'k', baseUrl: 'https://az.example/openai' }),
    key('oa', 'openai', { apiKey: 'k', baseUrl: 'https://api.openai.com/v1' }),
    key('oa-custom-url', 'openai', { apiKey: 'k', baseUrl: 'https://own.example/v1' }),
    key('oa-other-url', 'openai', { apiKey: 'k', baseUrl: 'https://other.example/v1/' }),
    key('io', 'ionos', { apiKey: 'k', baseUrl: 'https://ionos.example/v1' }),
    key('io-2', 'ionos', { apiKey: 'k', baseUrl: 'https://ionos.example/v1' }),
    key('vx', 'google', { projectId: 'p', location: 'l', authCredentials: '{}' }),
    key('vx-2', 'google', { projectId: 'p', location: 'l', authCredentials: '{}' }),
    key('nat', 'mistral', { apiKey: 'k', baseUrl: 'https://mistral.example' }),
    key('nat-no-url', 'groq', { apiKey: 'k' }),
    key('nat-2', 'mistral', { apiKey: 'k' }),
  ];

  test('each provider id has network_config on every key or on none', () => {
    const presence = new Map<string, Set<boolean>>();
    for (const providerKeyEntry of keys) {
      for (const config of buildBifrostProviderConfigs([providerKeyEntry])) {
        const seen = presence.get(config.provider) ?? new Set<boolean>();
        seen.add(config.network_config !== undefined);
        presence.set(config.provider, seen);
      }
    }

    expect([...presence.keys()].sort()).toEqual(
      [
        'azure',
        'groq',
        'ionos',
        'mistral',
        'oa-custom-url-custom',
        'oa-other-url-custom',
        'openai',
        'vertex',
      ].sort(),
    );
    for (const [provider, seen] of presence) {
      expect(seen.size, `${provider} mixes configs with and without network_config`).toBe(1);
    }
  });

  test('azure, openai and vertex never set it, all other paths always set it', () => {
    const configs = buildBifrostProviderConfigs(keys);
    const withoutNetworkConfig = configs
      .filter((config) => config.network_config === undefined)
      .map((config) => config.provider)
      .sort();

    expect(withoutNetworkConfig).toEqual(['azure', 'openai', 'vertex']);
  });
});
