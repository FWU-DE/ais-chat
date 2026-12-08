-- Token prices move from tenths of a cent to cent per 1M tokens and get unit-named fields.
UPDATE "llm_model"
SET "price_metadata" = jsonb_strip_nulls(
  ("price_metadata" - 'promptTokenPrice' - 'completionTokenPrice')
  || jsonb_build_object(
    'promptTokenPriceInCentPer1MillionTokens',
    trim_scale(("price_metadata"->>'promptTokenPrice')::numeric / 10),
    'completionTokenPriceInCentPer1MillionTokens',
    trim_scale(("price_metadata"->>'completionTokenPrice')::numeric / 10)
  )
)
WHERE "price_metadata" ? 'promptTokenPrice';
