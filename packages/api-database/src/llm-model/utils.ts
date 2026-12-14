import { TOKEN_AMOUNT_PER_PRICE } from './const';

// A double holds about 15 significant digits reliably and float noise starts at the 16th, e.g.
// 0.0014370399999999999. 12 digits leave a margin for the error summed up over a few operations
// and still exceed what a real cost needs (token counts of 7 digits times prices of 4 digits).
const COST_SIGNIFICANT_DIGITS = 12;

/** Removes floating point noise from a calculated cost. */
export const roundCostInCent = (cost: number) => Number(cost.toPrecision(COST_SIGNIFICANT_DIGITS));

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
  const cachedPrice = priceMetadata.cachedPromptTokenPriceInCentPer1MillionTokens ?? promptPrice;
  const cacheWritePrice = priceMetadata.cacheWriteTokenPriceInCentPer1MillionTokens ?? promptPrice;

  return roundCostInCent(
    (uncachedPromptTokens * promptPrice +
      cachedPromptTokens * cachedPrice +
      cacheWriteTokens * cacheWritePrice +
      usage.completionTokens * priceMetadata.completionTokenPriceInCentPer1MillionTokens) /
      TOKEN_AMOUNT_PER_PRICE,
  );
}

export function calculatePriceInCentByEmbeddingModelAndUsage({
  promptTokens,
  priceMetadata,
}: {
  priceMetadata: { promptTokenPriceInCentPer1MillionTokens: number };
  promptTokens: number;
}) {
  return roundCostInCent(
    (promptTokens * priceMetadata.promptTokenPriceInCentPer1MillionTokens) / TOKEN_AMOUNT_PER_PRICE,
  );
}
