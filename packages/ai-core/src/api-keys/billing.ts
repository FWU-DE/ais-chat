import {
  dbCreateCompletionUsage,
  dbCreateImageGenerationUsage,
  dbGetApiKeyLimit,
  dbGetCompletionUsageCostsSinceStartOfCurrentMonth,
  dbGetImageGenerationUsageCostsSinceStartOfCurrentMonth,
} from '@ais-chat/api-database';
import {
  calculatePriceInCentByTextModelAndUsage,
  calculatePriceInCentByUnitsAndPrices,
} from '@ais-chat/api-database/llm-model';

import type { AiModel as TextAiModel, TokenUsage } from '../chat/types';
import { AiModel, Usage } from '../images/types';
import type { AiModel as SpeechAiModel, SpeechUsage } from '../speech/types';

const NO_TOKEN_USAGE = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

function calculatePriceInCentByImageModelAndUsage({
  usage,
  priceMetadata,
}: {
  priceMetadata: {
    inputTextTokenPriceInCentPer1MillionTokens: number;
    inputImageTokenPriceInCentPer1MillionTokens: number;
    outputTextTokenPriceInCentPer1MillionTokens: number;
    outputImageTokenPriceInCentPer1MillionTokens: number;
  };
  usage: Usage;
}) {
  // These prices are in cent per 1 million tokens
  // Newer models include "image tokens" in their price metadata, which we calculate by multiplying the number of input/output image tokens with the input/outputImageTokenPriceInCentPer1MillionTokens.
  return calculatePriceInCentByUnitsAndPrices([
    {
      units: usage.input_text_tokens,
      priceInCentPer1MillionUnits: priceMetadata.inputTextTokenPriceInCentPer1MillionTokens,
    },
    {
      units: usage.input_image_tokens,
      priceInCentPer1MillionUnits: priceMetadata.inputImageTokenPriceInCentPer1MillionTokens,
    },
    {
      units: usage.output_text_tokens ?? 0,
      priceInCentPer1MillionUnits: priceMetadata.outputTextTokenPriceInCentPer1MillionTokens,
    },
    {
      units: usage.output_image_tokens,
      priceInCentPer1MillionUnits: priceMetadata.outputImageTokenPriceInCentPer1MillionTokens,
    },
  ]);
}

/** Calculates speech generation cost from the provider-reported character usage. */
export function calculatePriceInCentBySpeechModelAndUsage({
  priceMetadata,
  usage,
}: {
  priceMetadata: { priceInCentPer1MillionCharacters: number };
  usage: SpeechUsage;
}): number {
  return calculatePriceInCentByUnitsAndPrices([
    {
      units: usage.characters,
      priceInCentPer1MillionUnits: priceMetadata.priceInCentPer1MillionCharacters,
    },
  ]);
}

// TODO: Re-enable when embedding billing is implemented
// function calculatePriceInCentByEmbeddingModelAndUsage({
//   promptTokens,
//   priceMetadata,
// }: {
//   priceMetadata: { promptTokenPriceInCentPer1MillionTokens: number };
//   promptTokens: number;
// }) {
//   const promptTokenPrice = promptTokens * priceMetadata.promptTokenPriceInCentPer1MillionTokens;
//   return promptTokenPrice / TOKEN_AMOUNT_PER_PRICE;
// }

/**
 * Bills image generation usage to the specified API key.
 *
 * This function records and charges the cost of image generation
 * against the quota or billing account associated with the given API key.
 *
 * @param apiKeyId - The unique identifier of the API key to bill
 * @param imageModel - The image model used for generation
 * @param usage - Usage information for the image generation
 * @returns A promise that includes the price in cents charged for the operation
 */
export async function billImageGenerationUsageToApiKey(
  apiKeyId: string,
  imageModel: AiModel,
  usage?: Usage,
): Promise<number> {
  if (imageModel.priceMetadata.type !== 'image') {
    throw new Error(`Model ${imageModel.displayName} is not an image model`);
  }
  let priceInCent: number;
  if (!usage) {
    if (!('pricePerImageInCent' in imageModel.priceMetadata)) {
      throw new Error(
        `Model ${imageModel.displayName} pricing metadata does not support per-image billing`,
      );
    }
    priceInCent = imageModel.priceMetadata.pricePerImageInCent;
  } else {
    if (!('inputTextTokenPriceInCentPer1MillionTokens' in imageModel.priceMetadata)) {
      throw new Error(
        `Model ${imageModel.displayName} pricing metadata does not support token-based billing`,
      );
    }
    priceInCent = calculatePriceInCentByImageModelAndUsage({
      usage,
      priceMetadata: imageModel.priceMetadata,
    });
  }
  await dbCreateImageGenerationUsage({
    apiKeyId,
    modelId: imageModel.id,
    costsInCent: priceInCent,
  });
  return priceInCent;
}
/**
 * Bills text generation usage to the specified API key.
 *
 * This function records and charges the cost of text generation
 * against the quota or billing account associated with the given API key.
 *
 * @param apiKeyId - The unique identifier of the API key to bill
 * @param textModel - The text model used for generation
 * @param usage - Token usage information
 * @returns A promise that includes the price in cents charged for the operation
 */
export async function billTextGenerationUsageToApiKey(
  apiKeyId: string,
  textModel: TextAiModel,
  usage: TokenUsage,
): Promise<number> {
  if (textModel.priceMetadata.type !== 'text') {
    throw new Error(`Model ${textModel.id} is not a text model`);
  }
  const priceInCent = calculatePriceInCentByTextModelAndUsage({
    priceMetadata: textModel.priceMetadata,
    usage,
  });

  await dbCreateCompletionUsage({ apiKeyId, modelId: textModel.id, usage });
  return priceInCent;
}

/** Calculates the price from API model metadata and usage, used by the external API. */
export async function billSpeechUsageToApiKey(
  apiKeyId: string,
  speechModel: SpeechAiModel,
  usage: SpeechUsage,
): Promise<number> {
  if (speechModel.priceMetadata.type !== 'speech') {
    throw new Error(`Model ${speechModel.id} is not a speech model`);
  }
  const priceInCent = calculatePriceInCentBySpeechModelAndUsage({
    priceMetadata: speechModel.priceMetadata,
    usage,
  });
  await dbCreateCompletionUsage({
    apiKeyId,
    modelId: speechModel.id,
    usage: NO_TOKEN_USAGE,
    costsInCent: priceInCent,
  });
  return priceInCent;
}

/**
 * Records caller-calculated speech costs, used by chat-bot models from the app database.
 *
 * @param apiKeyId - The unique identifier of the API key to bill
 * @param modelId - The speech model used for generation
 * @param costsInCent - The cost of the generation in cents
 * @returns A promise that resolves to the price in cents charged for the operation
 */
export async function billPrecalculatedSpeechCostsToApiKey({
  apiKeyId,
  modelId,
  costsInCent,
}: {
  apiKeyId: string;
  modelId: string;
  costsInCent: number;
}): Promise<number> {
  await dbCreateCompletionUsage({ apiKeyId, modelId, usage: NO_TOKEN_USAGE, costsInCent });
  return costsInCent;
}

export async function isApiKeyOverQuota(apiKeyId: string): Promise<boolean> {
  // Get the API key limit and sum usage costs since the start of the month
  const [apiKeyData, completionCosts, imageCosts] = await Promise.all([
    dbGetApiKeyLimit(apiKeyId),
    dbGetCompletionUsageCostsSinceStartOfCurrentMonth({ apiKeyId }),
    dbGetImageGenerationUsageCostsSinceStartOfCurrentMonth({ apiKeyId }),
  ]);

  if (!apiKeyData) {
    throw new Error(`API key not found: ${apiKeyId}`);
  }

  const { limitInCent } = apiKeyData;

  // Calculate total usage
  const totalUsage = completionCosts + imageCosts;

  // Return true if usage exceeds the limit
  return totalUsage > limitInCent;
}
