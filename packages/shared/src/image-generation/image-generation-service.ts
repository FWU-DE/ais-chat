import type { LlmModel } from '@ais-chat/api-database';
import { dbGetLlmModelsByFederalStateId } from '@shared/db/functions/llm-model';
import { getStaticModelAssignments } from '@shared/llm-models/llm-model-service';

export async function getAvailableImageModelsForFederalState({
  federalStateId,
}: {
  federalStateId: string;
}): Promise<LlmModel[]> {
  const models = await dbGetLlmModelsByFederalStateId({ federalStateId });
  return models.filter((model) => model.priceMetadata.type === 'image');
}

export async function getImageModelsWithDefault(federalStateId: string) {
  const [imageModels, configuration] = await Promise.all([
    getAvailableImageModelsForFederalState({ federalStateId }),
    getStaticModelAssignments(),
  ]);
  const defaultImageModel =
    imageModels.find((model) => model.id === configuration?.['default-image']) ?? imageModels[0];
  return { imageModels, defaultImageModel };
}
