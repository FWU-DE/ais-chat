import { CENT_MULTIPLIER, PRICE_AND_CENT_MULTIPLIER, TOKEN_AMOUNT_PER_PRICE } from './const';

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
  completionTokenPrice: number;
  promptTokenPrice: number;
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

  // Cache prices are in cent per 1M tokens, the prompt price is in tenths of a cent.
  const promptPriceInCent = priceMetadata.promptTokenPrice / CENT_MULTIPLIER;
  const completionPriceInCent = priceMetadata.completionTokenPrice / CENT_MULTIPLIER;
  const cachedPriceInCent =
    priceMetadata.cachedPromptTokenPriceInCentPer1MillionTokens ?? promptPriceInCent;
  const cacheWritePriceInCent =
    priceMetadata.cacheWriteTokenPriceInCentPer1MillionTokens ?? promptPriceInCent;

  return (
    (uncachedPromptTokens * promptPriceInCent +
      cachedPromptTokens * cachedPriceInCent +
      cacheWriteTokens * cacheWritePriceInCent +
      usage.completionTokens * completionPriceInCent) /
    TOKEN_AMOUNT_PER_PRICE
  );
}

export function calculatePriceInCentByEmbeddingModelAndUsage({
  promptTokens,
  priceMetadata,
}: {
  priceMetadata: { promptTokenPrice: number };
  promptTokens: number;
}) {
  const promptTokenPrice = promptTokens * priceMetadata.promptTokenPrice;
  return promptTokenPrice / PRICE_AND_CENT_MULTIPLIER;
}
