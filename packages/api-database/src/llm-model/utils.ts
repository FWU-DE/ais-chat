import { PRICE_SCALE } from '@ais-chat/shared-core/schemas/llm-model-price-metadata';

import { TOKEN_AMOUNT_PER_PRICE } from './const';

// Rounding removes the float error of `price * PRICE_SCALE`, e.g. 4.4 → 440000.00000000006.
const toScaledPrice = (price: number) => Math.round(price * PRICE_SCALE);

/**
 * Sums `units * price` for prices in cent per 1M units. The sum runs on integers and is
 * divided only once at the end, so the result carries no accumulated floating point error.
 */
export function calculatePriceInCentByUnitsAndPrices(
  items: { units: number; priceInCentPer1MillionUnits: number }[],
) {
  const scaledSum = items.reduce(
    (sum, { units, priceInCentPer1MillionUnits }) =>
      sum + units * toScaledPrice(priceInCentPer1MillionUnits),
    0,
  );

  return scaledSum / (PRICE_SCALE * TOKEN_AMOUNT_PER_PRICE);
}

export type TextTokenUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** Subset of `promptTokens` served from the prompt cache. */
  cachedPromptTokens?: number;
  /** Subset of `promptTokens` written to the prompt cache. */
  cacheWriteTokens?: number;
};

export type TextPriceMetadata = {
  completionTokenPriceInCentPer1MillionTokens: number;
  promptTokenPriceInCentPer1MillionTokens: number;
  cachedPromptTokenPriceInCentPer1MillionTokens?: number;
  cacheWriteTokenPriceInCentPer1MillionTokens?: number;
};

export function calculatePriceInCentByTextModelAndUsage({
  priceMetadata,
  usage,
}: {
  priceMetadata: TextPriceMetadata;
  usage: TextTokenUsage;
}) {
  const cachedPromptTokens = usage.cachedPromptTokens ?? 0;
  const cacheWriteTokens = usage.cacheWriteTokens ?? 0;
  const uncachedPromptTokens = usage.promptTokens - cachedPromptTokens - cacheWriteTokens;

  const promptPrice = priceMetadata.promptTokenPriceInCentPer1MillionTokens;

  return calculatePriceInCentByUnitsAndPrices([
    { units: uncachedPromptTokens, priceInCentPer1MillionUnits: promptPrice },
    {
      units: cachedPromptTokens,
      priceInCentPer1MillionUnits:
        priceMetadata.cachedPromptTokenPriceInCentPer1MillionTokens ?? promptPrice,
    },
    {
      units: cacheWriteTokens,
      priceInCentPer1MillionUnits:
        priceMetadata.cacheWriteTokenPriceInCentPer1MillionTokens ?? promptPrice,
    },
    {
      units: usage.completionTokens,
      priceInCentPer1MillionUnits: priceMetadata.completionTokenPriceInCentPer1MillionTokens,
    },
  ]);
}

export function calculatePriceInCentByEmbeddingModelAndUsage({
  promptTokens,
  priceMetadata,
}: {
  priceMetadata: { promptTokenPriceInCentPer1MillionTokens: number };
  promptTokens: number;
}) {
  return calculatePriceInCentByUnitsAndPrices([
    {
      units: promptTokens,
      priceInCentPer1MillionUnits: priceMetadata.promptTokenPriceInCentPer1MillionTokens,
    },
  ]);
}
