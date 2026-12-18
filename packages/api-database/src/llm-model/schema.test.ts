import { describe, expect, it } from 'vitest';

import {
  getLlmProviderKeySettingsSchema,
  isBifrostNativeProvider,
  isValidLlmProviderName,
  llmProviderKeyGoogleSettingsSchema,
} from './schema';

describe('llmProviderKeyGoogleSettingsSchema', () => {
  it('accepts a string or object authCredentials value', () => {
    expect(
      llmProviderKeyGoogleSettingsSchema.safeParse({
        projectId: 'project-id',
        location: 'europe-west3',
        authCredentials: 'raw-credentials',
      }).success,
    ).toBe(true);

    expect(
      llmProviderKeyGoogleSettingsSchema.safeParse({
        projectId: 'project-id',
        location: 'europe-west3',
        authCredentials: {
          type: 'service_account',
          client_email: 'test@example.com',
        },
      }).success,
    ).toBe(true);
  });

  it('rejects non-string, non-object authCredentials values', () => {
    expect(
      llmProviderKeyGoogleSettingsSchema.safeParse({
        projectId: 'project-id',
        location: 'europe-west3',
        authCredentials: 123,
      }).success,
    ).toBe(false);
  });
});

describe('getLlmProviderKeySettingsSchema', () => {
  it('uses the Bifrost-native schema for an arbitrary provider name', () => {
    expect(
      getLlmProviderKeySettingsSchema('acme').safeParse({
        apiKey: 'sk-1',
        baseUrl: 'https://acme.example/api',
      }).success,
    ).toBe(true);
  });

  it('applies the default base URL for openai', () => {
    expect(getLlmProviderKeySettingsSchema('openai').parse({ apiKey: 'sk-1' })).toEqual({
      apiKey: 'sk-1',
      baseUrl: 'https://api.openai.com/v1',
    });
  });
});

describe('isValidLlmProviderName', () => {
  it('accepts the known provider types and arbitrary native names', () => {
    expect(isValidLlmProviderName('azure')).toBe(true);
    expect(isValidLlmProviderName('acme')).toBe(true);
  });

  it('rejects "vertex", which is Bifrost\'s provider id for a "google"-typed key', () => {
    expect(isValidLlmProviderName('vertex')).toBe(false);
  });

  it('rejects a name ending in the generated openai-custom-provider suffix', () => {
    expect(isValidLlmProviderName('groq-custom')).toBe(false);
  });

  it('rejects an empty name', () => {
    expect(isValidLlmProviderName('')).toBe(false);
  });
});

describe('isBifrostNativeProvider', () => {
  it('is false for reserved names', () => {
    expect(isBifrostNativeProvider('openai')).toBe(false);
    expect(isBifrostNativeProvider('google')).toBe(false);
    expect(isBifrostNativeProvider('groq')).toBe(true);
  });
});
