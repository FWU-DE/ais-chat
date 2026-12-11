import { describe, expect, it } from 'vitest';

import { llmModelPriceMetadataSchema } from './llm-model-price-metadata';

describe('llmModelPriceMetadataSchema text variant', () => {
  const base = {
    type: 'text',
    promptTokenPriceInCentPer1MillionTokens: 1,
    completionTokenPriceInCentPer1MillionTokens: 2,
  };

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

describe('llmModelPriceMetadataSchema legacy token prices', () => {
  it('maps legacy text prices from tenths of a cent to cent per 1M tokens', () => {
    expect(
      llmModelPriceMetadataSchema.parse({
        type: 'text',
        promptTokenPrice: 211.2,
        completionTokenPrice: 1672,
        cachedPromptTokenPriceInCentPer1MillionTokens: 4,
      }),
    ).toEqual({
      type: 'text',
      promptTokenPriceInCentPer1MillionTokens: 21.12,
      completionTokenPriceInCentPer1MillionTokens: 167.2,
      cachedPromptTokenPriceInCentPer1MillionTokens: 4,
    });
  });

  it('maps legacy embedding and safety prices', () => {
    for (const type of ['embedding', 'safety']) {
      expect(llmModelPriceMetadataSchema.parse({ type, promptTokenPrice: 20 })).toEqual({
        type,
        promptTokenPriceInCentPer1MillionTokens: 2,
      });
    }
  });

  it('maps the legacy image token prices to unit-named fields', () => {
    expect(
      llmModelPriceMetadataSchema.parse({
        type: 'image',
        inputTextTokenPrice: 414.5,
        inputImageTokenPrice: 635.04,
        outputTextTokenPrice: 828.1,
        outputImageTokenPrice: 2647.9,
      }),
    ).toEqual({
      type: 'image',
      inputTextTokenPriceInCentPer1MillionTokens: 414.5,
      inputImageTokenPriceInCentPer1MillionTokens: 635.04,
      outputTextTokenPriceInCentPer1MillionTokens: 828.1,
      outputImageTokenPriceInCentPer1MillionTokens: 2647.9,
    });
  });

  it('maps the legacy per-token speech prices to price 0', () => {
    expect(
      llmModelPriceMetadataSchema.parse({
        type: 'speech',
        inputTextTokenPrice: 76.56,
        outputAudioTokenPrice: 1531.2,
      }),
    ).toEqual({ type: 'speech', priceInCentPer1MillionCharacters: 0 });
  });

  it('rejects legacy and current price fields mixed', () => {
    expect(
      llmModelPriceMetadataSchema.safeParse({
        type: 'text',
        promptTokenPrice: 1,
        completionTokenPriceInCentPer1MillionTokens: 2,
      }).success,
    ).toBe(false);
  });
});

describe('llmModelPriceMetadataSchema price precision', () => {
  const text = {
    type: 'text',
    promptTokenPriceInCentPer1MillionTokens: 1,
    completionTokenPriceInCentPer1MillionTokens: 2,
  };

  it('accepts prices with up to five decimals', () => {
    for (const price of [0.00001, 4.4, 33.44, 21.25, 3000]) {
      expect(
        llmModelPriceMetadataSchema.safeParse({
          ...text,
          promptTokenPriceInCentPer1MillionTokens: price,
        }).success,
      ).toBe(true);
    }
  });

  it('rejects prices with more than five decimals', () => {
    for (const price of [0.000001, 4.123456]) {
      expect(
        llmModelPriceMetadataSchema.safeParse({
          ...text,
          promptTokenPriceInCentPer1MillionTokens: price,
        }).success,
      ).toBe(false);
    }
  });
});
