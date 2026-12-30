import { TOOL_NAMES } from '@/types/tool-names';

import type { ImageGenerationPromptState } from '../../utils/system-prompt';

type StoredMessage = { role: string; toolCalls?: { name: string }[] | null };

/**
 * Counts the answers of a session that called the image tool. The tool runs once per answer,
 * so rejected repeated calls in the same answer are no further attempt. Pass the full stored
 * messages, not the shortened history, otherwise older attempts are missed.
 */
export function countImageGenerationAttempts(messages: StoredMessage[]) {
  let attempts = 0;
  let answerAlreadyCounted = false;

  for (const message of messages) {
    if (message.role === 'user') {
      answerAlreadyCounted = false;
    } else if (
      !answerAlreadyCounted &&
      message.role === 'assistant' &&
      message.toolCalls?.some((call) => call.name === TOOL_NAMES.generateImage)
    ) {
      attempts++;
      answerAlreadyCounted = true;
    }
  }

  return attempts;
}

/**
 * Decides whether a custom chat offers the image tool and what the LLM is told about it.
 * Assistants have no limit: their callers pass `limit: undefined`.
 */
export function resolveCustomChatImageGeneration<TModel>({
  isFeatureEnabled,
  isOptionEnabled,
  imageModel,
  limit,
  attempts,
}: {
  isFeatureEnabled: boolean;
  isOptionEnabled: boolean;
  imageModel: TModel | undefined;
  limit: number | undefined;
  attempts: number;
}): { imageModel?: TModel; promptState?: ImageGenerationPromptState } {
  if (!isFeatureEnabled) return {};
  if (!isOptionEnabled || imageModel === undefined) return { promptState: { kind: 'unavailable' } };
  if (limit === undefined) return { imageModel };
  if (attempts >= limit) return { promptState: { kind: 'limit-reached' } };

  return { imageModel, promptState: { kind: 'remaining', count: limit - attempts } };
}
