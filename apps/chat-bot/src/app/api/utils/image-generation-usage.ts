import { generateImageWithBilling, TokenPointsExceededError } from '@ais-chat/ai-core';
import type { ImageGenerationRequestOptions } from '@ais-chat/ai-core/images/types';
import type { LlmModel } from '@ais-chat/api-database';
import { dbInsertConversationUsage } from '@shared/db/functions/token-usage';
import {
  constructNewMessageEvent,
  constructTokenBudgetExceededEvent,
  sendRabbitmqEvent,
} from '@shared/rabbitmq';
import { userHasReachedTokenPointsLimit } from '@shared/users/usage';

import type { UserAndContext } from '@/auth/types';

type ImageUsageConversation = {
  id: string;
  characterId: string | null;
};

/** Checks the user budget, generates and bills an image, then records and reports its usage. */
export async function generateBilledImage({
  user,
  usageConversationId,
  eventConversation,
  model,
  prompt,
  apiKeyId,
  options,
  safetyModelName,
  onGenerationAttempt,
}: {
  user: UserAndContext;
  usageConversationId: string;
  eventConversation?: ImageUsageConversation;
  model: LlmModel;
  prompt: string;
  apiKeyId: string;
  options?: ImageGenerationRequestOptions;
  safetyModelName?: string;
  onGenerationAttempt?: () => void;
}) {
  options?.abortSignal?.throwIfAborted();

  if (await userHasReachedTokenPointsLimit({ user })) {
    if (eventConversation) {
      await sendRabbitmqEvent(constructTokenBudgetExceededEvent({ user }));
    }
    throw new TokenPointsExceededError();
  }

  options?.abortSignal?.throwIfAborted();
  onGenerationAttempt?.();
  const result = await generateImageWithBilling(
    model.id,
    prompt.trim(),
    apiKeyId,
    options,
    safetyModelName,
  );

  await dbInsertConversationUsage({
    conversationId: usageConversationId,
    userId: user.id,
    modelId: model.id,
    completionTokens: 0,
    promptTokens: 0,
    costsInCent: result.priceInCents,
  });

  if (eventConversation) {
    await sendRabbitmqEvent(
      constructNewMessageEvent({
        user,
        promptTokens: 0,
        completionTokens: 0,
        costsInCent: result.priceInCents,
        provider: result.provider,
        modelName: result.modelName,
        anonymous: false,
        conversation: eventConversation,
      }),
    );
  }

  return result;
}
