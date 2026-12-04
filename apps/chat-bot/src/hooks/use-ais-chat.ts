'use client';

import type { ServerActionResult } from '@shared/actions/server-action-result';
import { logError } from '@shared/logging';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { AiActivityStep } from '@/types/ai-activity';
import {
  type ChatMessage,
  type ChatStatus,
  deserializeError,
  type SendMessageResult,
  toUIMessages,
  UIMessage,
} from '@/types/chat';
import { decodeChatStreamEvent, readTextStream } from '@/utils/streaming';

// Re-export for consumers
export type { ChatMessage, ChatStatus };

/**
 * Function type for sending chat messages.
 * Each chat type (main chat, character chat, shared chat) will implement this interface.
 */
export type SendMessageFn = (params: {
  messages: ChatMessage[];
  userMessage: ChatMessage;
  modelId: string;
  fileIds?: string[];
  sharedSessionId?: string;
  signal?: AbortSignal;
}) => Promise<ServerActionResult<SendMessageResult>>;

type ChatRequestContext = Pick<Parameters<SendMessageFn>[0], 'fileIds' | 'sharedSessionId'>;

export type UseChatOptions = {
  initialMessages?: ChatMessage[];
  modelId?: string;
  modelName?: string;
  sendMessage: SendMessageFn;
  onError?: (error: Error) => void;
  onFinish?: (message: ChatMessage) => void;
  onMessageCreated?: (messageId: string) => void;
};

export type UseChatReturn = {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  uiMessages: UIMessage[];
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  handleInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  handleSubmit: (
    e: React.FormEvent,
    options?: { fileIds?: string[]; userMessageId?: string; sharedSessionId?: string },
  ) => Promise<void>;
  isLoading: boolean;
  status: ChatStatus;
  activitySteps: AiActivityStep[];
  error: Error | null;
  reload: (context?: ChatRequestContext) => Promise<void>;
  stop: () => void;
};

function lastUserMessage(messages: ChatMessage[]): ChatMessage | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'user') {
      return messages[i] ?? null;
    }
  }
  return null;
}

/**
 * Custom hook to manage chat state and streaming.
 * Replaces the Vercel AI SDK's useChat hook with Server Actions.
 */
export function useAisChat({
  initialMessages = [],
  modelId,
  modelName,
  sendMessage,
  onError,
  onFinish,
  onMessageCreated,
}: UseChatOptions): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<ChatStatus>('ready');
  const [activitySteps, setActivitySteps] = useState<AiActivityStep[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  // Seed from the actual initial state (which may have been restored from
  // storage by the caller), so reload() works after a page refresh.
  const lastUserMessageRef = useRef<ChatMessage | null>(lastUserMessage(messages));

  useEffect(() => {
    lastUserMessageRef.current = lastUserMessage(messages);
  }, [messages]);

  const isLoading = status === 'submitted' || status === 'streaming';

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setInput(e.target.value);
    },
    [],
  );

  const submitMessage = useCallback(
    async (
      userMessage: ChatMessage,
      fileIds?: string[],
      existingMessages?: ChatMessage[],
      sharedSessionId?: string,
    ) => {
      if (!modelId) {
        const err = new Error('No model selected');
        setError(err);
        setStatus('error');
        onError?.(err);
        return;
      }

      setStatus('submitted');
      setError(null);
      setActivitySteps([]);
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      // Add user message immediately
      const baseMessages = existingMessages ?? messages;
      const newMessages = [...baseMessages, userMessage];
      setMessages(newMessages);
      lastUserMessageRef.current = userMessage;

      try {
        const actionResult = await sendMessage({
          messages: newMessages,
          userMessage,
          modelId,
          fileIds,
          sharedSessionId,
          signal: abortController.signal,
        });

        if (!actionResult.success) {
          throw deserializeError(actionResult.error);
        }

        const result = actionResult.value;

        // We need to handle the first chunk separately to avoid missing content
        let firstChunk = true;
        let assistantActivitySteps: AiActivityStep[] = [];

        const ensureAssistantMessage = () => {
          if (!firstChunk) {
            return;
          }

          const assistantMessage: ChatMessage = {
            id: result.messageId,
            role: 'assistant',
            content: '',
            createdAt: new Date(),
            modelName,
            activitySteps: assistantActivitySteps.length > 0 ? assistantActivitySteps : undefined,
          };

          setMessages((prev) => [...prev, assistantMessage]);
          setStatus('streaming');
          firstChunk = false;
        };

        // Stream the response using native ReadableStream
        for await (const content of readTextStream(result.stream, abortController.signal)) {
          if (content !== undefined && content !== null) {
            const streamEvent = decodeChatStreamEvent(content);

            if (streamEvent?.type === 'error') {
              throw deserializeError(streamEvent.error);
            }

            if (streamEvent?.type === 'ai_activity') {
              assistantActivitySteps = streamEvent.steps;
              setActivitySteps(assistantActivitySteps);
              ensureAssistantMessage();

              setMessages((prev) => {
                const updated = [...prev];
                const lastIdx = updated.length - 1;

                if (updated[lastIdx]?.role === 'assistant') {
                  updated[lastIdx] = {
                    ...updated[lastIdx]!,
                    activitySteps: assistantActivitySteps,
                  };
                }

                return updated;
              });

              continue;
            }

            if (streamEvent?.type === 'generated_image') {
              ensureAssistantMessage();
              setMessages((prev) => {
                const updated = [...prev];
                const lastIdx = updated.length - 1;
                if (updated[lastIdx]?.role === 'assistant') {
                  updated[lastIdx] = {
                    ...updated[lastIdx]!,
                    content: streamEvent.content,
                    generatedImageFileId: streamEvent.fileId,
                  };
                }
                return updated;
              });
              continue;
            }

            ensureAssistantMessage();
            setMessages((prev) => {
              const updated = [...prev];
              const lastIdx = updated.length - 1;
              if (updated[lastIdx]?.role === 'assistant') {
                updated[lastIdx] = {
                  ...updated[lastIdx]!,
                  content: updated[lastIdx]!.content + content,
                };
              }
              return updated;
            });
          }
        }

        // Get final message for onFinish callback
        setMessages((prev) => {
          const lastMsg = prev[prev.length - 1];
          if (lastMsg?.role === 'assistant') {
            onFinish?.(lastMsg);
          }
          return prev;
        });

        setActivitySteps([]);
        setStatus('ready');
      } catch (err) {
        if (abortController.signal.aborted) {
          setStatus('ready');
          setError(null);
          return;
        }
        const error = err instanceof Error ? err : new Error('Unknown error');
        setError(error);
        setStatus('error');
        setActivitySteps([]);
        onError?.(error);
        logError('Error in submitMessage', error);

        // Remove the assistant placeholder on error
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (
            last?.role === 'assistant' &&
            last.content === '' &&
            last.generatedImageFileId === undefined
          ) {
            return prev.slice(0, -1);
          }
          return prev;
        });
      } finally {
        if (abortControllerRef.current === abortController) {
          abortControllerRef.current = null;
        }
      }
    },
    [messages, modelId, modelName, sendMessage, onError, onFinish],
  );

  const handleSubmit = useCallback(
    async (
      e: React.FormEvent,
      options?: { fileIds?: string[]; userMessageId?: string; sharedSessionId?: string },
    ) => {
      e.preventDefault();

      if (!input.trim() || isLoading) return;

      const userMessage: ChatMessage = {
        id: options?.userMessageId ?? crypto.randomUUID(),
        role: 'user',
        content: input.trim(),
        createdAt: new Date(),
      };

      // Call onMessageCreated immediately so files can be associated with this message ID
      onMessageCreated?.(userMessage.id);

      setInput('');
      await submitMessage(userMessage, options?.fileIds, undefined, options?.sharedSessionId);
    },
    [input, isLoading, submitMessage, onMessageCreated],
  );

  const reload = useCallback(
    async (context?: ChatRequestContext) => {
      // Derived from the current messages, as the ref is only updated after a render commit.
      const messageContent = lastUserMessage(messages) ?? lastUserMessageRef.current;
      if (!messageContent) return;

      const lastUserIndex = messages.findIndex((msg) => msg.id === messageContent.id);

      // Sadly this is needed, so we don't need to wait for a re-render between updating the messages and submitting
      // Otherwise, i'd use setMessages with a function update. (Also note: function updates to not allow you to update surrounding variables / it happens unreliably)
      const curMessages = messages.slice(0, lastUserIndex);

      // Remove all assistant messages after the last user message, and the user message itself
      setMessages(curMessages);

      await submitMessage(messageContent, context?.fileIds, curMessages, context?.sharedSessionId);
    },
    [submitMessage, messages],
  );

  const stop = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  return {
    messages,
    setMessages,
    uiMessages: toUIMessages(messages),
    input,
    setInput,
    handleInputChange,
    handleSubmit,
    isLoading,
    status,
    activitySteps,
    error,
    reload,
    stop,
  };
}
