'use client';

import { useCallback } from 'react';
import { z } from 'zod';

import { sendCharacterMessageAction } from '@/app/api/character/actions';
import { sendChatMessageAction } from '@/app/api/chat/actions';
import { sendLearningScenarioMessageAction } from '@/app/api/learning-scenario/actions';
import { type ChatStatus, type UIMessage } from '@/types/chat';

import {
  type ChatMessage,
  type SendMessageFn,
  useAisChat,
  type UseChatReturn,
} from './use-ais-chat';

// Re-export types for convenience
export type { ChatMessage, ChatStatus, UIMessage, UseChatReturn };

const chatStreamErrorSchema = z.object({
  error: z.object({ name: z.string(), message: z.string() }),
});

/**
 * Hook for main chat (with optional character/customGpt)
 */
export function useMainChat(options: {
  conversationId: string;
  initialMessages?: ChatMessage[];
  modelId?: string;
  modelName?: string;
  characterId?: string;
  learningScenarioId?: string;
  assistantId?: string;
  onError?: (error: Error) => void;
  onFinish?: (message: ChatMessage) => void;
  onMessageCreated?: (messageId: string) => void;
}): UseChatReturn {
  const { conversationId, characterId, learningScenarioId, assistantId, ...rest } = options;

  const sendMessage: SendMessageFn = useCallback(
    async ({ messages, userMessage, modelId, fileIds, signal }) => {
      if (characterId || learningScenarioId || assistantId) {
        return sendChatMessageAction({
          conversationId,
          messages,
          modelId,
          characterId,
          learningScenarioId,
          assistantId,
          fileIds,
        });
      }
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          message: userMessage,
          modelId,
          fileIds,
        }),
        signal,
      });
      if (!response.ok || !response.body) {
        const failure = chatStreamErrorSchema.safeParse(await response.json().catch(() => null));
        return {
          success: false as const,
          error: {
            ...(failure.data?.error ?? { name: 'Error', message: 'Chat request failed' }),
            statusCode: response.status,
          },
        };
      }
      const messageId = response.headers.get('X-Chat-Message-Id');
      if (!messageId) {
        await response.body.cancel().catch(() => undefined);
        return {
          success: false as const,
          error: { name: 'Error', message: 'Missing message ID', statusCode: 500 },
        };
      }

      const decoder = new TextDecoder();
      const reader = response.body.getReader();
      let pending = '';
      const stream = new ReadableStream<string>({
        async pull(controller) {
          let enqueued = false;
          while (!enqueued) {
            const { done, value } = await reader.read();
            pending += decoder.decode(value, { stream: !done });
            const lines = pending.split('\n');
            pending = lines.pop() ?? '';
            for (const line of lines) {
              if (line.length > 0) {
                const parsed: unknown = JSON.parse(line);
                if (typeof parsed !== 'string') {
                  throw new Error('Invalid chat stream frame');
                }
                controller.enqueue(parsed);
                enqueued = true;
              }
            }
            if (done) {
              if (pending.length > 0) {
                throw new Error('Incomplete chat stream frame');
              }
              controller.close();
              return;
            }
          }
        },
        cancel(reason) {
          return reader.cancel(reason);
        },
      });
      return { success: true as const, value: { stream, messageId } };
    },
    [conversationId, characterId, learningScenarioId, assistantId],
  );

  return useAisChat({
    sendMessage,
    ...rest,
  });
}

/**
 * Hook for character chat (shared character)
 */
export function useCharacterChat(options: {
  characterId: string;
  inviteCode: string;
  initialMessages?: ChatMessage[];
  modelId?: string;
  onError?: (error: Error) => void;
  onFinish?: (message: ChatMessage) => void;
}): UseChatReturn {
  const { characterId, inviteCode, ...rest } = options;

  const sendMessage: SendMessageFn = useCallback(
    async ({ userMessage, fileIds, sharedSessionId }) => {
      return sendCharacterMessageAction({
        characterId,
        inviteCode,
        userMessage,
        fileIds,
        sharedSessionId,
      });
    },
    [characterId, inviteCode],
  );

  return useAisChat({
    sendMessage,
    ...rest,
  });
}

/**
 * Hook for shared school chat (learning scenario)
 */
export function useLearningScenarioChat(options: {
  learningScenarioId: string;
  inviteCode: string;
  initialMessages?: ChatMessage[];
  modelId?: string;
  onError?: (error: Error) => void;
  onFinish?: (message: ChatMessage) => void;
}): UseChatReturn {
  const { learningScenarioId, inviteCode, ...rest } = options;

  const sendMessage: SendMessageFn = useCallback(
    async ({ userMessage, fileIds, sharedSessionId }) => {
      return sendLearningScenarioMessageAction({
        learningScenarioId,
        inviteCode,
        userMessage,
        fileIds,
        sharedSessionId,
      });
    },
    [learningScenarioId, inviteCode],
  );

  return useAisChat({
    sendMessage,
    ...rest,
  });
}
