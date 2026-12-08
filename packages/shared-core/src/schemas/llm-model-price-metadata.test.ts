import { describe, expect, it } from 'vitest';

import { llmModelPriceMetadataSchema } from './llm-model-price-metadata';

describe('llmModelPriceMetadataSchema text variant', () => {
  const base = { type: 'text', promptTokenPrice: 1, completionTokenPrice: 2 };

  it('accepts optional cache prices', () => {
    const metadata = {
      ...base,
      cachedPromptTokenPriceInCentPer1MillionTokens: 0.5,
      cacheWriteTokenPriceInCentPer1MillionTokens: 1.25,
    };

    expect(llmModelPriceMetadataSchema.parse(metadata)).toEqual(metadata);
  });

  it('accepts a text price without cache prices', () => {
    expect(llmModelPriceMetadataSchema.safeParse(base).success).toBe(true);
  });

  it('rejects unknown keys', () => {
    expect(llmModelPriceMetadataSchema.safeParse({ ...base, unknownPrice: 1 }).success).toBe(false);
  });
});
