import type { Message as AiCoreMessage } from '@ais-chat/ai-core';
import { mergeToolCallTextIntoFinalMessages } from '@shared/conversation/merge-tool-call-text';
import { dbGetFilesInIds, linkFilesToSharedChatMessage } from '@shared/db/functions/files';
import {
  dbDeleteRegeneratedSharedChatMessages,
  dbGetOrCreateSharedChatConversation,
  dbGetSharedChatConversation,
  dbGetSharedChatConversationMessageFileIds,
  dbGetSharedChatConversationMessages,
  dbInsertSharedChatContent,
  dbInsertSharedChatContentBatch,
} from '@shared/db/functions/shared-chat-conversation';
import { ForbiddenError, InvalidArgumentError } from '@shared/error';
import { isToolRelatedMessage } from '@shared/utils/tool-related-message';

import type { ChatMessage } from '@/types/chat';
import { getActivitySteps } from '@/utils/chat/messages';

import { verifySharedChatFileAccess } from './shared-chat-file-service';

type SharedChatFile = {
  id: string;
  name: string;
  type: string;
  size: number;
  /** Lets the page tell generated images from uploads after a reload. */
  isGeneratedImage: boolean;
};

export type SharedChatConversationHistory = {
  messages: ChatMessage[];
  filesByMessageId: Array<{ messageId: string; files: SharedChatFile[] }>;
};

export async function loadSharedChatConversationMessages({
  sharedSessionId,
  inviteCode,
  entityType,
  entityId,
}: {
  sharedSessionId: string;
  inviteCode: string;
  entityType: 'character' | 'learningScenario';
  entityId: string;
}): Promise<SharedChatConversationHistory> {
  const conversation = await dbGetSharedChatConversation({
    conversationId: sharedSessionId,
    inviteCode,
    entityType,
    entityId,
  });
  if (conversation === undefined) {
    return { messages: [], filesByMessageId: [] };
  }

  const messages = mergeToolCallTextIntoFinalMessages(
    await dbGetSharedChatConversationMessages(conversation.id),
  );
  const activityByMessageId = getActivitySteps(messages, { hideSensitiveDetails: true });
  const messageFileIds = await dbGetSharedChatConversationMessageFileIds(conversation.id);
  const fileIds = messageFileIds.map((mapping) => mapping.fileId);
  const files = await dbGetFilesInIds([...new Set(fileIds)]);
  const filesById = new Map(
    files.map((file) => [
      file.id,
      {
        id: file.id,
        name: file.name,
        type: file.type,
        size: file.size,
        isGeneratedImage: file.metadata?.generatedImage === true,
      },
    ]),
  );

  return {
    messages: messages
      .filter((message) => !isToolRelatedMessage(message))
      .map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        activitySteps: activityByMessageId.get(message.id),
      })),
    filesByMessageId: [...new Set(messageFileIds.map((mapping) => mapping.messageId))].map(
      (messageId) => ({
        messageId,
        files: messageFileIds
          .filter((mapping) => mapping.messageId === messageId)
          .map((mapping) => mapping.fileId)
          .map((fileId) => filesById.get(fileId))
          .filter((file): file is NonNullable<typeof file> => file !== undefined),
      }),
    ),
  };
}

/**
 * Validates and prepares one shared-chat conversation using the persisted conversation as the source of truth.
 * New user message is inserted, while regenerated turns discard their previous assistant/tool
 * responses. The returned callback persists the completed assistant response and agent-loop messages.
 */
export async function prepareSharedChatConversation({
  sharedSessionId,
  inviteCode,
  entityType,
  entityId,
  initialMessage,
  userMessage,
  fileIds,
}: {
  sharedSessionId?: string;
  inviteCode: string;
  entityType: 'character' | 'learningScenario';
  entityId: string;
  initialMessage?: string | null;
  userMessage: ChatMessage;
  fileIds?: string[];
}) {
  if (sharedSessionId === undefined || sharedSessionId.trim() === '') {
    throw new ForbiddenError('Not authorized to access this shared chat conversation');
  }

  if (userMessage.role !== 'user') {
    throw new InvalidArgumentError('A user message is required');
  }

  const conversation = await dbGetOrCreateSharedChatConversation({
    conversationId: sharedSessionId,
    inviteCode,
    entityType,
    entityId,
  });
  if (conversation === undefined) {
    throw new ForbiddenError('Not authorized to access this shared chat conversation');
  }

  const currentFileIds = [...new Set(fileIds ?? [])];
  if (currentFileIds.length > 0) {
    const uploadedFiles = await dbGetFilesInIds(currentFileIds);
    if (uploadedFiles.length !== currentFileIds.length) {
      throw new ForbiddenError('Not authorized to access this file');
    }
    await verifySharedChatFileAccess(uploadedFiles, sharedSessionId);
  }

  const { previousMessages, userMessageOrderNumber } = await prepareSharedChatMessageForProcessing({
    conversationId: sharedSessionId,
    userMessage,
    fileIds: currentFileIds,
  });
  const storedFileIds = (await dbGetSharedChatConversationMessageFileIds(sharedSessionId)).map(
    (mapping) => mapping.fileId,
  );

  // The opener is not stored in the conversation; it always comes from the entity.
  const openingMessages: ChatMessage[] = initialMessage
    ? [{ id: 'initial-message', role: 'assistant', content: initialMessage }]
    : [];

  return {
    sharedSessionId,
    messages: [...openingMessages, ...previousMessages, userMessage],
    fileIds: [...new Set([...currentFileIds, ...storedFileIds])],
    persistResponse: async ({
      assistantMessageId,
      agentLoopMessages,
      reasoningSummary,
      generatedImageId,
    }: {
      assistantMessageId: string;
      agentLoopMessages: AiCoreMessage[];
      reasoningSummary?: string;
      /** A generated image already tied to the session; it is attached to this answer. */
      generatedImageId?: string;
    }) => {
      const finalMessageIndex = agentLoopMessages.length - 1;
      const messagesToPersist = agentLoopMessages.map((message, index) => ({
        // The final assistant message gets the ID that was returned to the client for streaming
        id: index === finalMessageIndex ? assistantMessageId : crypto.randomUUID(),
        conversationId: sharedSessionId,
        ...message,
        reasoningSummary: index === finalMessageIndex ? (reasoningSummary ?? null) : null,
        content: message.content,
        role: message.role,
        toolCalls: message.toolCalls ?? null,
        toolCallId: message.toolCallId ?? null,
      }));

      await dbInsertSharedChatContentBatch(
        messagesToPersist.map((message, index) => ({
          ...message,
          orderNumber: userMessageOrderNumber + 1 + index,
        })),
      );

      if (generatedImageId !== undefined) {
        await linkFilesToSharedChatMessage({
          conversationMessageId: assistantMessageId,
          conversationId: sharedSessionId,
          fileIds: [generatedImageId],
        });
      }
    },
  };
}

/**
 * Prepares a user message for processing and removes any existing responses after it when regenerating the assistant response.
 */
async function prepareSharedChatMessageForProcessing({
  conversationId,
  userMessage,
  fileIds,
}: {
  conversationId: string;
  userMessage: ChatMessage;
  fileIds: string[];
}): Promise<{ previousMessages: ChatMessage[]; userMessageOrderNumber: number }> {
  const storedMessages = await dbGetSharedChatConversationMessages(conversationId);
  const storedUserMessage = storedMessages.find(
    (message) => message.id === userMessage.id && message.role === 'user',
  );

  let userMessageOrderNumber: number;
  if (storedUserMessage !== undefined) {
    userMessageOrderNumber = storedUserMessage.orderNumber;
    await dbDeleteRegeneratedSharedChatMessages({
      conversationId,
      orderNumber: userMessageOrderNumber,
    });
  } else {
    userMessageOrderNumber = (storedMessages.at(-1)?.orderNumber ?? -1) + 1;
    const insertedMessage = await dbInsertSharedChatContent({
      conversationId,
      id: userMessage.id,
      content: userMessage.content,
      role: 'user',
      orderNumber: userMessageOrderNumber,
      toolCalls: null,
      toolCallId: null,
    });
    if (insertedMessage === undefined) {
      throw new InvalidArgumentError('The message could not be stored, please try again');
    }
  }

  await linkFilesToSharedChatMessage({
    conversationMessageId: userMessage.id,
    conversationId,
    fileIds,
  });

  const previousMessages: ChatMessage[] = storedMessages
    .filter((message) => message.orderNumber < userMessageOrderNumber)
    .map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      toolCalls: message.toolCalls ?? undefined,
      toolCallId: message.toolCallId ?? undefined,
    }));

  return { previousMessages, userMessageOrderNumber };
}
