import { z } from 'zod';

import type { TokenUsage } from '../types';

// Bifrost reports cache tokens as a subset of `input_tokens`. Each count exists under a Bifrost
// name (current) and an OpenAI-compatible name (legacy), which Bifrost mirrors for OpenAI SDK
// clients; the legacy names are only fallbacks.
const cacheUsageSchema = z.object({
  input_tokens_details: z
    .object({
      // Current: tokens served from the prompt cache.
      cached_read_tokens: z.number().nullish(),
      // Legacy: OpenAI's name for cache reads.
      cached_tokens: z.number().nullish(),
      // Current: tokens written to the prompt cache.
      cached_write_tokens: z.number().nullish(),
      // Legacy: OpenAI's name for cache writes.
      cache_write_tokens: z.number().nullish(),
    })
    .nullish(),
});

/** Extracts the prompt-cache token counts from a Bifrost usage payload, omitting zero counts. */
export function parseCacheUsage(
  rawUsage: unknown,
): Pick<TokenUsage, 'cachedPromptTokens' | 'cacheWriteTokens'> {
  const details = cacheUsageSchema.safeParse(rawUsage).data?.input_tokens_details;
  const cachedPromptTokens = details?.cached_read_tokens ?? details?.cached_tokens ?? 0;
  const cacheWriteTokens = details?.cached_write_tokens ?? details?.cache_write_tokens ?? 0;

  return {
    ...(cachedPromptTokens > 0 ? { cachedPromptTokens } : {}),
    ...(cacheWriteTokens > 0 ? { cacheWriteTokens } : {}),
  };
}
