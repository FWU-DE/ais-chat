import type { LlmModel } from '@ais-chat/api-database';
import { dbGetFederalStateWithApiKeyIdWithResult } from '@shared/db/functions/federal-state';
import {
  dbGetLlmModelsByFederalStateId,
  dbGetModelByIdAndFederalStateId,
} from '@shared/db/functions/llm-model';
import {
  getAuxiliaryModel,
  getStrongAuxiliaryModel,
} from '@shared/llm-models/auxiliary-model-service';
import { getDefaultModel, getSafetyModel } from '@shared/llm-models/llm-model-service';
import { logError } from '@shared/logging';
import { errorifyAsyncFn } from '@shared/utils/error';

export function getSearchParamsFromUrl(url: string) {
  const [, ...rest] = url.split('?');

  if (rest === undefined) {
    return new URLSearchParams();
  }

  return new URLSearchParams(rest.join('?'));
}

export const getModelAndApiKeyWithResult = errorifyAsyncFn(getModelAndApiKey);
async function getModelAndApiKey({
  federalStateId,
  modelId,
}: {
  federalStateId: string;
  modelId: string;
}): Promise<{ model: LlmModel; apiKeyId: string }> {
  const [error, federalStateObject] = await dbGetFederalStateWithApiKeyIdWithResult({
    federalStateId,
  });

  if (error !== null) {
    logError('Error fetching federal state with API key:', error);
    throw new Error(error.message);
  }

  let model = await dbGetModelByIdAndFederalStateId({ modelId, federalStateId });

  if (model === undefined) {
    model = await getDefaultModelByFederalStateId(federalStateId);

    if (model === undefined) {
      const defaultModelError = new Error(
        `Could not find default model for federal state with id ${federalStateId}`,
      );
      logError(defaultModelError.message, defaultModelError);
      throw defaultModelError;
    }
  }

  return {
    model,
    apiKeyId: federalStateObject.apiKeyId,
  };
}

export { getAuxiliaryModel, getSafetyModel, getStrongAuxiliaryModel };

/**
 * Get the default model for the federal state
 * @returns The default model for the federal state
 */
export async function getDefaultModelByFederalStateId(
  federalStateId: string,
): Promise<LlmModel | undefined> {
  const models = await dbGetLlmModelsByFederalStateId({ federalStateId });
  return getDefaultModel({ federalStateId, models });
}
