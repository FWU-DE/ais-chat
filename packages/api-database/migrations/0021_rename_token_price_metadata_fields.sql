-- Token prices get unit-named fields; text, embedding and safety prices also move from tenths of a cent to cent per 1M tokens.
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

UPDATE "llm_model"
SET "price_metadata" =
  ("price_metadata" - 'inputTextTokenPrice' - 'inputImageTokenPrice' - 'outputTextTokenPrice' - 'outputImageTokenPrice')
  || jsonb_build_object(
    'inputTextTokenPriceInCentPer1MillionTokens', "price_metadata"->'inputTextTokenPrice',
    'inputImageTokenPriceInCentPer1MillionTokens', "price_metadata"->'inputImageTokenPrice',
    'outputTextTokenPriceInCentPer1MillionTokens', "price_metadata"->'outputTextTokenPrice',
    'outputImageTokenPriceInCentPer1MillionTokens', "price_metadata"->'outputImageTokenPrice'
  )
WHERE "price_metadata"->>'type' = 'image' AND "price_metadata" ? 'inputTextTokenPrice';
