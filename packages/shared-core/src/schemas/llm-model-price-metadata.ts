import { z } from 'zod';

// Single source of truth for the shape of an LLM model's `priceMetadata`.
// Two variants share `type: 'image'` (distinguished by their fields), so this
// stays a plain union rather than a discriminated union. Each variant is
// `.strict()` so mixed/extra fields (e.g. both `pricePerImageInCent` and
// token-based fields) are rejected instead of silently matching the first
// variant and dropping the rest via Zod's default strip-unknown behavior.
//
// All token prices are in cent per 1M tokens.

// Costs are calculated on prices scaled to integers to avoid floating point errors,
// so a price may have at most `log10(PRICE_SCALE)` decimals.
export const PRICE_SCALE = 100_000;

const price = z.number().multipleOf(1 / PRICE_SCALE);

const cachePriceShape = {
  cachedPromptTokenPriceInCentPer1MillionTokens: price.optional(),
  cacheWriteTokenPriceInCentPer1MillionTokens: price.optional(),
};

export const llmModelPriceMetadataVariants = [
  z
    .object({
      type: z.literal('text'),
      completionTokenPriceInCentPer1MillionTokens: price,
      promptTokenPriceInCentPer1MillionTokens: price,
      ...cachePriceShape,
    })
    .strict(),
  z
    .object({
      type: z.literal('image'),
      pricePerImageInCent: z.number(),
    })
    .strict(),
  z
    .object({
      type: z.literal('image'),
      inputTextTokenPriceInCentPer1MillionTokens: price,
      inputImageTokenPriceInCentPer1MillionTokens: price,
      outputTextTokenPriceInCentPer1MillionTokens: price,
      outputImageTokenPriceInCentPer1MillionTokens: price,
    })
    .strict(),
  z
    .object({
      type: z.literal('embedding'),
      promptTokenPriceInCentPer1MillionTokens: price,
    })
    .strict(),
  z
    .object({
      type: z.literal('safety'),
      promptTokenPriceInCentPer1MillionTokens: price,
    })
    .strict(),
  z
    .object({
      type: z.literal('speech'),
      priceInCentPer1MillionCharacters: price,
    })
    .strict(),
] as const;

// Legacy image token prices only lack the unit in their field names; the values are unchanged.
const legacyImageVariant = z
  .object({
    type: z.literal('image'),
    inputTextTokenPrice: z.number(),
    inputImageTokenPrice: z.number(),
    outputTextTokenPrice: z.number(),
    outputImageTokenPrice: z.number(),
  })
  .strict()
  .transform((metadata) => ({
    type: metadata.type,
    inputTextTokenPriceInCentPer1MillionTokens: metadata.inputTextTokenPrice,
    inputImageTokenPriceInCentPer1MillionTokens: metadata.inputImageTokenPrice,
    outputTextTokenPriceInCentPer1MillionTokens: metadata.outputTextTokenPrice,
    outputImageTokenPriceInCentPer1MillionTokens: metadata.outputImageTokenPrice,
  }));

// Gemini flash TTS models were once priced per token (`inputTextTokenPrice`,
// `outputAudioTokenPrice`). Mapping them to price 0 keeps these models loadable from the database.
const legacySpeechVariant = z
  .object({
    type: z.literal('speech'),
    inputTextTokenPrice: z.number(),
    outputAudioTokenPrice: z.number(),
  })
  .strict()
  .transform(({ type }) => ({ type, priceInCentPer1MillionCharacters: 0 }));

export const llmModelPriceMetadataSchema = z.union([
  ...llmModelPriceMetadataVariants,
  legacyImageVariant,
  legacySpeechVariant,
]);

export type LlmModelPriceMetadata = z.infer<typeof llmModelPriceMetadataSchema>;
