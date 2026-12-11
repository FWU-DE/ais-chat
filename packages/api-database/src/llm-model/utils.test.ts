import { describe, expect, it } from 'vitest';

import { calculatePriceInCentByTextModelAndUsage } from './utils';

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
});
