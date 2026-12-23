import { HELP_MODE_ASSISTANT_ID } from '@shared/db/const';
import type { ImageGenerationQuota } from '@shared/db/functions/image-generation-quota';
import type { sharedChatConversationTable } from '@shared/db/schema';
import type { ConversationModel } from '@shared/db/types';
import { getImageModelsWithDefault } from '@shared/image-generation/image-generation-service';

import type { UserAndContext } from '@/auth/types';
import type { ImageGenerationModel } from '@/utils/images/generated-image-service';

export type ChatImageGeneration = {
  model: ImageGenerationModel;
  quota?: ImageGenerationQuota;
};

export async function resolveImageGeneration({
  federalState,
  conversation,
  customChat,
}: {
  federalState: UserAndContext['federalState'];
  conversation: ConversationModel | typeof sharedChatConversationTable.$inferSelect;
  customChat?: { id: string; imageGenerationLimit: number | null };
}): Promise<{ imageGeneration?: ChatImageGeneration; prompt: string }> {
  const disabled = {
    prompt: customChat ? '\nBildgenerierung ist in diesem Chat nicht aktiviert.' : '',
  };
  if (
    !federalState.featureToggles.isImageGenerationEnabled ||
    ('type' in conversation && conversation.type !== 'chat') ||
    customChat?.id === HELP_MODE_ASSISTANT_ID
  ) {
    return disabled;
  }

  let quota: ImageGenerationQuota | undefined;
  let prompt = '';
  if (customChat) {
    const limit = customChat.imageGenerationLimit;
    if (!limit) return disabled;
    const remaining = limit - conversation.imageGenerationCount;
    if (remaining <= 0) {
      return { prompt: '\nDas Bildkontingent für diesen Chat ist aufgebraucht.' };
    }
    quota = { conversationId: conversation.id, shared: 'shareId' in conversation, limit };
    prompt = `\nVerbleibende Bildgenerierungen in diesem Chat zu Beginn dieser Antwort: ${remaining}.`;
  }

  const { defaultImageModel } = await getImageModelsWithDefault(federalState.id);
  if (!defaultImageModel) return disabled;
  return { imageGeneration: { model: defaultImageModel, quota }, prompt };
}
