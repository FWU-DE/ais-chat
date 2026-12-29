import { getImageModelsWithDefault } from '@shared/image-generation/image-generation-service';

import type { UserAndContext } from '@/auth/types';

import {
  countImageGenerationAttempts,
  resolveCustomChatImageGeneration,
} from '../chat/tools/generate-image-availability';

export async function getSharedChatImageGeneration({
  federalState,
  entity,
  messages,
}: {
  federalState: Pick<UserAndContext['federalState'], 'id' | 'featureToggles'>;
  entity: { isImageGenerationEnabled: boolean; imageGenerationLimit: number };
  /** The full stored messages of the session, not the shortened history. */
  messages: { role: string; toolCalls?: { name: string }[] | null }[];
}) {
  const isFeatureEnabled = federalState.featureToggles.isImageGenerationEnabled === true;
  const defaultImageModel =
    isFeatureEnabled && entity.isImageGenerationEnabled
      ? (await getImageModelsWithDefault(federalState.id)).defaultImageModel
      : undefined;

  return resolveCustomChatImageGeneration({
    isFeatureEnabled,
    isOptionEnabled: entity.isImageGenerationEnabled,
    imageModel: defaultImageModel,
    limit: entity.imageGenerationLimit,
    attempts: countImageGenerationAttempts(messages),
  });
}
