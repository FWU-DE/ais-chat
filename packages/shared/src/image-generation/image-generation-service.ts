import type { LlmModel } from '@ais-chat/api-database';
import { dbGetLlmModelsByFederalStateId } from '@shared/db/functions/llm-model';
import { findStaticModelByRoleAndFederalStateId } from '@shared/llm-models/llm-model-service';

/**
 * Fetches available image generation models from database
 * Filters models by priceMetadata.type === 'image'
 * and returns only image generation models available to the user's federal state
 */
export async function getAvailableImageModelsForFederalState({
  federalStateId,
}: {
  federalStateId: string;
}): Promise<LlmModel[]> {
  const allModels = await dbGetLlmModelsByFederalStateId({ federalStateId });

  // Filter for image generation models
  const imageModels = allModels.filter((model) => model.priceMetadata.type === 'image');

  return imageModels;
}

/**
 * Returns the default image generation model if it is included in the provided list,
 * otherwise returns the first model in the list or undefined if the list is empty.
 */
export async function getDefaultImageModel({
  imageModels,
  federalStateId,
}: {
  imageModels: LlmModel[];
  federalStateId: string;
}): Promise<LlmModel | undefined> {
  const configuredModel = await findStaticModelByRoleAndFederalStateId({
    role: 'default-image',
    federalStateId,
  });
  return imageModels.find((model) => model.id === configuredModel?.id) ?? imageModels[0];
}

/**
 * Returns the image generation model that is preselected for the federal state,
 * or undefined if the federal state has no image generation model.
 */
export async function getDefaultImageModelForFederalState({
  federalStateId,
}: {
  federalStateId: string;
}): Promise<LlmModel | undefined> {
  const imageModels = await getAvailableImageModelsForFederalState({ federalStateId });
  return getDefaultImageModel({ imageModels, federalStateId });
}
