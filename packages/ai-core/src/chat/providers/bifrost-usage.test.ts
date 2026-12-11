import { describe, expect, it } from 'vitest';

import { parseCacheUsage } from './bifrost-usage';

const withDetails = (input_tokens_details: unknown) => ({ input_tokens: 10, input_tokens_details });

describe('parseCacheUsage', () => {
  it('reads cached tokens, preferring cached_read_tokens over the legacy cached_tokens', () => {
    expect(parseCacheUsage(withDetails({ cached_read_tokens: 7424, cached_tokens: 1 }))).toEqual({
      cachedPromptTokens: 7424,
    });
    expect(parseCacheUsage(withDetails({ cached_tokens: 5 }))).toEqual({ cachedPromptTokens: 5 });
  });

  it('reads cache writes, preferring cached_write_tokens over cache_write_tokens', () => {
    expect(
      parseCacheUsage(withDetails({ cached_write_tokens: 100, cache_write_tokens: 1 })),
    ).toEqual({ cacheWriteTokens: 100 });
    expect(parseCacheUsage(withDetails({ cache_write_tokens: 7 }))).toEqual({
      cacheWriteTokens: 7,
    });
  });

  it('returns an empty object for zero, absent or malformed values', () => {
    expect(parseCacheUsage(withDetails({ cached_read_tokens: 0, cached_write_tokens: 0 }))).toEqual(
      {},
    );
    expect(parseCacheUsage(undefined)).toEqual({});
    expect(parseCacheUsage(withDetails('x'))).toEqual({});
    expect(parseCacheUsage(withDetails({ cached_read_tokens: 'many' }))).toEqual({});
  });
});
