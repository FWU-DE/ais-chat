import { describe, expect, it } from 'vitest';

import {
  calculatePriceInCentByEmbeddingModelAndUsage,
  calculatePriceInCentByTextModelAndUsage,
} from './utils';

const priceMetadata = {
  promptTokenPriceInCentPer1MillionTokens: 10,
  completionTokenPriceInCentPer1MillionTokens: 50,
};
const usage = { promptTokens: 1_000_000, completionTokens: 100_000, totalTokens: 1_100_000 };

describe('calculatePriceInCentByTextModelAndUsage', () => {
  it('bills prompt and completion tokens without cache fields', () => {
    expect(calculatePriceInCentByTextModelAndUsage({ priceMetadata, usage })).toBeCloseTo(15);
  });

  it('bills cached and written tokens at their own prices', () => {
    const result = calculatePriceInCentByTextModelAndUsage({
      priceMetadata: {
        ...priceMetadata,
        cachedPromptTokenPriceInCentPer1MillionTokens: 1,
        cacheWriteTokenPriceInCentPer1MillionTokens: 12.5,
      },
      usage: { ...usage, cachedPromptTokens: 300_000, cacheWriteTokens: 200_000 },
    });

    expect(result).toBeCloseTo(12.8);
  });

  it('bills cache tokens at the prompt price without cache prices', () => {
    const result = calculatePriceInCentByTextModelAndUsage({
      priceMetadata,
      usage: { ...usage, cachedPromptTokens: 300_000, cacheWriteTokens: 200_000 },
    });

    expect(result).toBeCloseTo(15);
  });

  it('falls back to the prompt price for the cache price that is not set', () => {
    const cachedOnly = calculatePriceInCentByTextModelAndUsage({
      priceMetadata: { ...priceMetadata, cachedPromptTokenPriceInCentPer1MillionTokens: 1 },
      usage: { ...usage, cachedPromptTokens: 300_000, cacheWriteTokens: 200_000 },
    });
    const writeOnly = calculatePriceInCentByTextModelAndUsage({
      priceMetadata: { ...priceMetadata, cacheWriteTokenPriceInCentPer1MillionTokens: 12.5 },
      usage: { ...usage, cachedPromptTokens: 300_000, cacheWriteTokens: 200_000 },
    });

    expect(cachedOnly).toBeCloseTo(12.3);
    expect(writeOnly).toBeCloseTo(15.5);
  });

  it('bills text tokens without floating point noise', () => {
    const withoutCache = calculatePriceInCentByTextModelAndUsage({
      priceMetadata: {
        promptTokenPriceInCentPer1MillionTokens: 4.4,
        completionTokenPriceInCentPer1MillionTokens: 33.44,
      },
      usage: { promptTokens: 167, completionTokens: 21, totalTokens: 188 },
    });
    const withCache = calculatePriceInCentByTextModelAndUsage({
      priceMetadata: {
        promptTokenPriceInCentPer1MillionTokens: 3,
        completionTokenPriceInCentPer1MillionTokens: 15,
        cachedPromptTokenPriceInCentPer1MillionTokens: 0.3,
      },
      usage: {
        promptTokens: 6_892,
        completionTokens: 1_043,
        totalTokens: 7_935,
        cachedPromptTokens: 6_884,
      },
    });

    expect(withoutCache).toBe(0.00143704);
    expect(withCache).toBe(0.0177342);
  });

  it('bills prices with five decimals without floating point noise', () => {
    const result = calculatePriceInCentByTextModelAndUsage({
      priceMetadata: {
        promptTokenPriceInCentPer1MillionTokens: 0.00001,
        completionTokenPriceInCentPer1MillionTokens: 0.00001,
      },
      usage: { promptTokens: 700_000, completionTokens: 300_000, totalTokens: 1_000_000 },
    });

    expect(result).toBe(0.00001);
  });
});

describe('calculatePriceInCentByEmbeddingModelAndUsage', () => {
  it('bills embedding tokens without floating point noise', () => {
    const result = calculatePriceInCentByEmbeddingModelAndUsage({
      priceMetadata: { promptTokenPriceInCentPer1MillionTokens: 4.4 },
      promptTokens: 167,
    });

    expect(result).toBe(0.0007348);
  });
});
