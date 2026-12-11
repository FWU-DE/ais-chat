import { z } from 'zod';

// Single source of truth for the shape of an LLM model's `priceMetadata`.
// Two variants share `type: 'image'` (distinguished by their fields), so this
// stays a plain union rather than a discriminated union. Each variant is
// `.strict()` so mixed/extra fields (e.g. both `pricePerImageInCent` and
// token-based fields) are rejected instead of silently matching the first
// variant and dropping the rest via Zod's default strip-unknown behavior.
//
// All token prices are in cent per 1M tokens.
const cachePriceShape = {
  cachedPromptTokenPriceInCentPer1MillionTokens: z.number().optional(),
  cacheWriteTokenPriceInCentPer1MillionTokens: z.number().optional(),
};

export const llmModelPriceMetadataVariants = [
  z
    .object({
      type: z.literal('text'),
      completionTokenPriceInCentPer1MillionTokens: z.number(),
      promptTokenPriceInCentPer1MillionTokens: z.number(),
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
      inputTextTokenPriceInCentPer1MillionTokens: z.number(),
      inputImageTokenPriceInCentPer1MillionTokens: z.number(),
      outputTextTokenPriceInCentPer1MillionTokens: z.number(),
      outputImageTokenPriceInCentPer1MillionTokens: z.number(),
    })
    .strict(),
  z
    .object({
      type: z.literal('embedding'),
      promptTokenPriceInCentPer1MillionTokens: z.number(),
    })
    .strict(),
  z
    .object({
      type: z.literal('safety'),
      promptTokenPriceInCentPer1MillionTokens: z.number(),
    })
    .strict(),
  z
    .object({
      type: z.literal('speech'),
      priceInCentPer1MillionCharacters: z.number(),
    })
    .strict(),
] as const;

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
  legacySpeechVariant,
]);

export type LlmModelPriceMetadata = z.infer<typeof llmModelPriceMetadataSchema>;
