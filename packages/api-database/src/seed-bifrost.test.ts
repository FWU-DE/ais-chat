import { describe, expect, it, vi } from 'vitest';

const { values, onConflictDoUpdate } = vi.hoisted(() => ({
  values: vi.fn(),
  onConflictDoUpdate: vi.fn(),
}));

vi.mock('./db', () => ({
  db: {
    insert: vi.fn(() => ({ values })),
  },
}));

vi.mock('./bifrost-provider-sync', () => ({
  syncAllBifrostProviders: vi.fn(),
}));

import { llmProviderKeyTable } from './schema';
import { seedProviderKeysForModels } from './seed-bifrost';

describe('seedProviderKeysForModels', () => {
  it('preserves the legacy key name while storing provider-free settings', async () => {
    values.mockReturnValue({ onConflictDoUpdate });
    onConflictDoUpdate.mockReturnValue({ returning: vi.fn().mockResolvedValue([]) });
    const settings = { apiKey: 'example', baseUrl: 'https://api.openai.com/v1' };

    await seedProviderKeysForModels([
      {
        name: 'gpt-4',
        displayName: 'GPT-4',
        priceMetadata: {
          type: 'text',
          promptTokenPriceInCentPer1MillionTokens: 1,
          completionTokenPriceInCentPer1MillionTokens: 1,
        },
        providerKey: { provider: 'openai', settings },
      },
    ]);

    expect(values).toHaveBeenCalledWith({
      name: 'openai-eea13bf0',
      provider: 'openai',
      settings,
    });
    expect(onConflictDoUpdate).toHaveBeenCalledWith({
      target: llmProviderKeyTable.name,
      set: { provider: 'openai', settings },
    });
  });
});
