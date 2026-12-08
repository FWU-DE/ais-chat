import {
  type Message as AiCoreMessage,
  type ModelUsage,
  runAgentLoop,
  TokenPointsExceededError,
  type TokenUsage,
} from '@ais-chat/ai-core';
import {
  getAssistantForExistingConversation,
  getAssistantForNewChat,
} from '@shared/assistants/assistant-service';
import {
  getCharacterForChatSession,
  getCharacterForExistingConversation,
} from '@shared/characters/character-service';
import { HELP_MODE_ASSISTANT_ID } from '@shared/db/const';
import {
  dbDeleteRegeneratedConversationMessage,
  dbGetConversationAndMessages,
  dbGetOrCreateConversation,
  dbGetRecentOwnedConversationImages,
  dbInsertChatContent,
  dbInsertChatContentBatch,
  dbInsertGeneratedImageFile,
  dbUpdateConversationTitle,
} from '@shared/db/functions/chat';
import {
  dbGetAttachedFileByEntityId,
  dbVerifyFileOwner,
  linkFilesToConversation,
} from '@shared/db/functions/files';
import { dbInsertConversationUsage } from '@shared/db/functions/token-usage';
import { dbUpdateLastUsedModelByUserId } from '@shared/db/functions/user';
import type {
  AssistantSelectModel,
  CharacterSelectModel,
  ConversationSelectModel,
  LearningScenarioSelectModel,
} from '@shared/db/schema';
import type { ConversationMessageModel, InsertConversationMessageModel } from '@shared/db/types';
import { ForbiddenError, NotFoundError } from '@shared/error';
import {
  getAvailableImageModelsForFederalState,
  getDefaultImageModel,
} from '@shared/image-generation/image-generation-service';
import {
  getLearningScenarioForChatSession,
  getLearningScenarioForExistingConversation,
} from '@shared/learning-scenarios/learning-scenario-service';
import { logError } from '@shared/logging';
import {
  constructNewMessageEvent,
  constructTokenBudgetExceededEvent,
  sendRabbitmqEvent,
} from '@shared/rabbitmq';
import { userHasReachedTokenPointsLimit } from '@shared/users/usage';

import { UserAndContext } from '@/auth/types';
import { ChatMessage, SendMessageResult } from '@/types/chat';
import { convertMessageModelToMessage } from '@/utils/chat/messages';
import { deepEqual } from '@/utils/object';
import { createTextStream, encodeChatStreamEvent } from '@/utils/streaming';

import { ingestWebContent } from '../rag/ingestWebContent';
import { resolveAgentNameForTracing } from '../utils/agent-name';
import { extractUrls } from '../utils/extract-urls';
import { getChatModelSelection } from '../utils/model-circuit-breaker';
import { getAuxiliaryModel, getModelAndApiKeyWithResult, getSafetyModel } from '../utils/utils';
import { createAiActivityStream } from './ai-activity-stream';
import { buildTools } from './build-tools';
import { createGeneratedImageLifecycle } from './generated-image-lifecycle';
import { prepareAgentMessages } from './prepare-agent-messages';
import { constructChatSystemPrompt } from './system-prompt';
import {
  type GeneratedImageToolOptions,
  IMAGE_REFERENCE_SLOT_LIMIT,
} from './tools/generate-image-tool';
import {
  annotateMessageAttachmentNames,
  convertToAiCoreMessages,
  getChatTitle,
  limitChatHistory,
} from './utils';
import { isWebSearchAvailable, isWebSearchEnabledForEntity } from './websearch';

// Exports for testing
export { handleRegenerationProcessing, prepareMessageForProcessing };

type CustomChatIds = {
  characterId?: string | undefined;
  learningScenarioId?: string | undefined;
  assistantId?: string | undefined;
};

function ensureConversationCustomChatIdsMatch({
  incomingIds,
  storedIds,
}: {
  incomingIds: CustomChatIds;
  storedIds: CustomChatIds;
}) {
  if (!deepEqual(incomingIds, storedIds)) {
    throw new NotFoundError('Conversation not found');
  }
}

/**
 * Prepares message state for processing by handling regeneration vs new message logic.
 * Returns normalized state for the caller to use consistently.
 */
async function prepareMessageForProcessing({
  conversationId,
  userMessage,
  activeConversationMessages,
}: {
  conversationId: string;
  userMessage: ChatMessage;
  activeConversationMessages: ConversationMessageModel[];
}): Promise<{
  isRegeneration: boolean;
  conversationMessages: ConversationMessageModel[];
  userMessageOrderNumber: number;
}> {
  // In case of regeneration, we need to find the latest stored user message as the base msg.
  const latestStoredUserMsg = activeConversationMessages.find(
    (message) => message.id === userMessage.id && message.role === 'user',
  );
  const isRegeneration = latestStoredUserMsg !== undefined;

  let updatedConversationMessages = activeConversationMessages;

  if (isRegeneration && latestStoredUserMsg) {
    updatedConversationMessages = await handleRegenerationProcessing({
      conversationId,
      latestStoredUserMsg: latestStoredUserMsg,
      activeConversationMessages,
    });
  }

  const latestOrderNumber =
    updatedConversationMessages[updatedConversationMessages.length - 1]?.orderNumber ?? 0;
  const userMessageOrderNumber = latestStoredUserMsg?.orderNumber ?? latestOrderNumber + 1;

  return {
    isRegeneration,
    conversationMessages: updatedConversationMessages,
    userMessageOrderNumber,
  };
}

async function handleRegenerationProcessing({
  conversationId,
  latestStoredUserMsg,
  activeConversationMessages,
}: {
  conversationId: string;
  latestStoredUserMsg: ConversationMessageModel;
  activeConversationMessages: ConversationMessageModel[];
}): Promise<ConversationMessageModel[]> {
  await dbDeleteRegeneratedConversationMessage({
    conversationId,
    orderNumber: latestStoredUserMsg.orderNumber,
  });

  // The old regenerated messages are now soft-deleted in the DB, but activeConversationMessages still contains them until a reload.
  // We need to filter them out for the rest of the processing.
  return activeConversationMessages.filter(
    (message) => message.orderNumber <= latestStoredUserMsg.orderNumber,
  );
}

/**
 * Server Action to send a chat message and stream the response.
 * Returns a streamable value that the client can consume.
 */
async function resolveChatImageToolOptions({
  user,
  conversation,
  safetyModelName,
  stageImage,
}: {
  user: UserAndContext;
  conversation: ConversationSelectModel;
  safetyModelName?: string;
  stageImage: GeneratedImageToolOptions['stageImage'];
}): Promise<GeneratedImageToolOptions | undefined> {
  const isEligibleChat =
    user.userRole === 'teacher' &&
    user.federalState.featureToggles.isImageGenerationEnabled === true &&
    conversation.type === 'chat' &&
    conversation.characterId === null &&
    conversation.learningScenarioId === null &&
    conversation.assistantId === null;
  if (!isEligibleChat) {
    return undefined;
  }

  const imageModel = await getDefaultImageModel({
    imageModels: await getAvailableImageModelsForFederalState({
      federalStateId: user.federalState.id,
    }),
    federalStateId: user.federalState.id,
  });
  if (!imageModel) {
    return undefined;
  }

  // Only load references once a model is confirmed, and overlap that query with the key lookup.
  const [imageModelAndKeyResult, references] = await Promise.all([
    getModelAndApiKeyWithResult({
      modelId: imageModel.id,
      federalStateId: user.federalState.id,
    }),
    dbGetRecentOwnedConversationImages({
      conversationId: conversation.id,
      userId: user.id,
      limit: IMAGE_REFERENCE_SLOT_LIMIT,
    }),
  ]);
  const [imageModelError, imageModelAndApiKey] = imageModelAndKeyResult;
  if (imageModelError !== null) {
    return undefined;
  }

  return {
    user,
    conversation,
    model: imageModel,
    apiKeyId: imageModelAndApiKey.apiKeyId,
    safetyModelName,
    references,
    stageImage,
  };
}

export async function sendChatMessage({
  conversationId,
  messages,
  modelId,
  characterId,
  learningScenarioId,
  assistantId,
  fileIds,
  user,
  requestSignal,
}: {
  conversationId: string;
  messages: ChatMessage[];
  modelId: string;
  characterId?: string;
  learningScenarioId?: string;
  assistantId?: string;
  fileIds?: string[];
  user: UserAndContext;
  requestSignal?: AbortSignal;
}): Promise<SendMessageResult> {
  if (fileIds && fileIds.length > 0) {
    const ownsAllFiles = await Promise.all(
      fileIds.map((fileId) => dbVerifyFileOwner({ fileId, userId: user.id })),
    );
    if (ownsAllFiles.some((isOwner) => !isOwner)) {
      throw new ForbiddenError('Not authorized to attach this file');
    }
  }

  // Get model and API key
  const [error, modelAndApiKey] = await getModelAndApiKeyWithResult({
    modelId,
    federalStateId: user.federalState.id,
  });

  if (error !== null) {
    throw new Error(error.message);
  }

  const { model: definedModel, apiKeyId } = modelAndApiKey;
  const modelSelection = await getChatModelSelection({
    model: definedModel,
    federalStateId: user.federalState.id,
  });
  const safetyModel = await getSafetyModel();

  // Get auxiliary model for title generation
  const auxiliaryModel = await getAuxiliaryModel(user.federalState.id);
  const [errorAux, auxiliaryModelAndApiKey] = await getModelAndApiKeyWithResult({
    modelId: auxiliaryModel.id,
    federalStateId: user.federalState.id,
  });

  if (errorAux !== null) {
    throw new Error(errorAux.message);
  }

  const activeAuxiliaryModelAndApiKey = auxiliaryModelAndApiKey;

  let activeCharacter: CharacterSelectModel | undefined;
  let activeLearningScenario: LearningScenarioSelectModel | undefined;
  let activeAssistant: AssistantSelectModel | undefined;

  const existingConversationObject = await dbGetConversationAndMessages({
    conversationId,
    userId: user.id,
  });

  if (existingConversationObject !== undefined) {
    ensureConversationCustomChatIdsMatch({
      incomingIds: { characterId, learningScenarioId, assistantId },
      storedIds: {
        characterId: existingConversationObject.conversation.characterId ?? undefined,
        learningScenarioId: existingConversationObject.conversation.learningScenarioId ?? undefined,
        assistantId: existingConversationObject.conversation.assistantId ?? undefined,
      },
    });
  }

  if (characterId !== undefined) {
    activeCharacter = existingConversationObject
      ? await getCharacterForExistingConversation({
          characterId,
          conversationId,
          user,
        })
      : await getCharacterForChatSession({ characterId, user });

    if (activeCharacter.suspended) {
      throw new NotFoundError('Character not found');
    }
  }

  if (learningScenarioId !== undefined) {
    activeLearningScenario = existingConversationObject
      ? await getLearningScenarioForExistingConversation({
          learningScenarioId,
          conversationId,
          user,
        })
      : await getLearningScenarioForChatSession({ learningScenarioId, user });

    if (activeLearningScenario.suspended) {
      throw new NotFoundError('Learning scenario not found');
    }
  }

  if (assistantId !== undefined) {
    activeAssistant = existingConversationObject
      ? await getAssistantForExistingConversation({ assistantId, conversationId, user })
      : await getAssistantForNewChat({ assistantId, user });

    if (activeAssistant.suspended) {
      throw new NotFoundError('Assistant not found');
    }
  }

  // Get or create conversation
  const conversation = await dbGetOrCreateConversation({
    conversationId,
    userId: user.id,
    characterId,
    learningScenarioId,
    assistantId,
  });

  if (conversation === undefined) {
    throw new Error('Could not get or create conversation');
  }

  const activeConversation = conversation;

  const conversationObject =
    existingConversationObject ??
    (await dbGetConversationAndMessages({
      conversationId: activeConversation.id,
      userId: user.id,
    }));

  if (conversationObject === undefined) {
    throw new Error('Could not get conversation object');
  }

  const activeConversationObject = conversationObject;

  ensureConversationCustomChatIdsMatch({
    incomingIds: { characterId, learningScenarioId, assistantId },
    storedIds: {
      characterId: activeConversation.characterId ?? undefined,
      learningScenarioId: activeConversation.learningScenarioId ?? undefined,
      assistantId: activeConversation.assistantId ?? undefined,
    },
  });

  // Check budget limit after we have the conversation for proper event tracking
  if (await userHasReachedTokenPointsLimit({ user })) {
    await sendRabbitmqEvent(constructTokenBudgetExceededEvent({ user }));
    throw new TokenPointsExceededError();
  }

  // Get the user message (last message should be from user)
  const userMessage = messages[messages.length - 1];
  if (!userMessage || userMessage.role !== 'user') {
    throw new Error('No user message found');
  }

  const activeUserMessage = userMessage;

  const {
    isRegeneration,
    conversationMessages: activeConversationMessages,
    userMessageOrderNumber,
  } = await prepareMessageForProcessing({
    conversationId: activeConversation.id,
    userMessage: activeUserMessage,
    activeConversationMessages: activeConversationObject.messages,
  });

  if (!isRegeneration) {
    await dbInsertChatContent({
      conversationId: activeConversation.id,
      id: userMessage.id,
      content: userMessage.content,
      role: 'user',
      userId: user.id,
      modelName: modelSelection.modelName,
      orderNumber: userMessageOrderNumber,
    });
  }

  // Link files to conversation
  if (fileIds && fileIds.length > 0) {
    await linkFilesToConversation({
      fileIds,
      conversationMessageId: userMessage.id,
      conversationId: conversation.id,
    });
  }

  // Get related files and content
  const relatedFileEntities = await dbGetAttachedFileByEntityId({
    conversationId: conversation.id,
    characterId,
    learningScenarioId,
    assistantId,
  });

  const urls = extractUrls({
    assistant: activeAssistant,
    character: activeCharacter,
    learningScenario: activeLearningScenario,
  });
  const ingestResult = await ingestWebContent({
    urls,
    federalStateId: user.federalState.id,
  });

  const attachedLinks =
    activeAssistant?.attachedLinks ??
    activeCharacter?.attachedLinks ??
    activeLearningScenario?.attachedLinks ??
    [];

  const allowWebTools =
    activeAssistant?.id === HELP_MODE_ASSISTANT_ID
      ? isWebSearchAvailable()
      : isWebSearchEnabledForEntity(
          activeCharacter ??
            activeLearningScenario ??
            activeAssistant ?? { isWebSearchEnabled: true },
        );

  // Update last used model
  await dbUpdateLastUsedModelByUserId({ modelName: definedModel.name, userId: user.id });

  // Use DB messages as source of truth — they include intermediate tool call/result
  // messages from the agent loop that the client doesn't track
  const fullMessages: ChatMessage[] = isRegeneration
    ? convertMessageModelToMessage(activeConversationMessages)
    : [...convertMessageModelToMessage(activeConversationMessages), userMessage];

  // Prune messages
  const prunedMessages = limitChatHistory(
    annotateMessageAttachmentNames(fullMessages, relatedFileEntities),
  );

  const messagesWithImages = await prepareAgentMessages({
    messages: prunedMessages,
    relatedFileEntities,
    model: definedModel,
    modelSelection,
    safetyModelName: safetyModel?.name,
    apiKeyId,
  });

  const generatedImageLifecycle = createGeneratedImageLifecycle();
  const imageGeneration = await resolveChatImageToolOptions({
    user,
    conversation: activeConversation,
    safetyModelName: safetyModel?.name,
    stageImage: generatedImageLifecycle.stageImage,
  });

  const {
    stream,
    signal: generationSignal,
    update,
    done,
    error: streamError,
  } = createTextStream({ requestSignal });

  const tools = buildTools({
    user,
    characterId,
    learningScenarioId,
    assistantId,
    conversationId: activeConversation.id,
    webSearchSettings: activeCharacter ?? activeLearningScenario ?? activeAssistant,
    relatedFileEntities,
    attachedLinks,
    sourceUrls: ingestResult.processedUrls,
    allowWebTools,
    modelSelection,
    apiKeyId,
    imageGeneration,
  });
  const aiActivity = createAiActivityStream(update);

  // Build system prompt
  const systemPrompt = constructChatSystemPrompt({
    character: activeCharacter,
    learningScenario: activeLearningScenario,
    assistant: activeAssistant,
    isTeacher: user.userRole === 'teacher',
    federalState: user.federalState,
    activeToolDefinitions: Object.values(tools.toolRegistry).map((entry) => entry.definition),
  });

  const assistantMessageId = crypto.randomUUID();
  const assistantMessageOrderNumber = userMessageOrderNumber + 1;
  async function persistUsage({
    usage,
    priceInCents,
    modelUsages,
  }: {
    usage: TokenUsage;
    priceInCents: number;
    modelUsages: ModelUsage[];
  }) {
    if (modelUsages.length === 0) {
      return;
    }

    // Agentic requests can invoke several models across iterations. Persist each usage
    // entry separately so pricing and reporting stay associated with the serving model.
    await Promise.all(
      modelUsages.map((modelUsage) =>
        dbInsertConversationUsage({
          conversationId: activeConversation.id,
          userId: user.id,
          modelId: modelUsage.modelId,
          completionTokens: modelUsage.usage.completionTokens,
          promptTokens: modelUsage.usage.promptTokens,
          costsInCent: modelUsage.priceInCents,
        }),
      ),
    );

    // Report the real provider/model that generated the first response, i.e. the one that
    // served the first agentic iteration.
    const firstModelUsage = modelUsages.at(0);
    if (!firstModelUsage) {
      return;
    }
    const { provider, modelName } = firstModelUsage;

    await sendRabbitmqEvent(
      constructNewMessageEvent({
        user,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        costsInCent: priceInCents,
        provider,
        modelName,
        anonymous: false,
        conversation: activeConversation,
      }),
    );
  }

  async function persistAssistantMessage({
    usage,
    priceInCents,
    agentLoopMessages,
    modelUsages,
    reasoningSummary,
  }: {
    usage: TokenUsage;
    priceInCents: number;
    agentLoopMessages: AiCoreMessage[];
    modelUsages: ModelUsage[];
    reasoningSummary?: string;
  }) {
    const finalMessageIndex = agentLoopMessages.length - 1;
    const messagesToInsert: InsertConversationMessageModel[] = agentLoopMessages.map(
      (message, index) => ({
        // The final assistant message gets the id returned to the client for the stream.
        ...(index === finalMessageIndex
          ? { id: assistantMessageId, reasoningSummary: reasoningSummary ?? null }
          : {}),
        content: message.content,
        role: message.role,
        userId: user.id,
        orderNumber: assistantMessageOrderNumber + index,
        modelName: definedModel.name,
        conversationId: activeConversation.id,
        toolCalls: message.toolCalls ?? null,
        toolCallId: message.toolCallId ?? null,
        parameters: null,
        isLegacyAggregatedContent: false,
      }),
    );
    const generatedImage = generatedImageLifecycle.prepareMessagesAndStreamPayload({
      messagesToInsert,
      assistantMessageId,
    });
    if (generatedImage) {
      await dbInsertGeneratedImageFile({
        messages: messagesToInsert,
        image: generatedImage.file,
      });
      generatedImageLifecycle.markPersisted();
      update(
        encodeChatStreamEvent({
          type: 'generated_image',
          fileId: generatedImage.streamPayload.fileId,
          content: generatedImage.streamPayload.content,
        }),
      );
    } else {
      await dbInsertChatContentBatch(messagesToInsert);
    }

    await generatedImageLifecycle.cleanupUnpersisted();

    const isFirstTurn = !activeConversationMessages.some(
      (message) => message.role === 'user' && message.id !== activeUserMessage.id,
    );
    if (isFirstTurn || activeConversation.name === null) {
      const chatTitle = await getChatTitle({
        modelId: auxiliaryModel.id,
        apiKeyId: activeAuxiliaryModelAndApiKey.apiKeyId,
        message: activeUserMessage,
      });
      await dbUpdateConversationTitle({
        name: chatTitle,
        conversationId: activeConversation.id,
        userId: user.id,
      });
    }

    await persistUsage({ usage, priceInCents, modelUsages });
  }

  async function persistEmptyAssistantMessage() {
    await dbInsertChatContent({
      id: assistantMessageId,
      content: '',
      role: 'assistant',
      userId: user.id,
      orderNumber: assistantMessageOrderNumber,
      modelName: definedModel.name,
      conversationId: activeConversation.id,
      isLegacyAggregatedContent: false,
    });
  }

  function hasPersistableAgentLoopOutput(agentLoopMessages: AiCoreMessage[]) {
    return agentLoopMessages.some(
      (message) =>
        message.content.length > 0 ||
        (message.role === 'assistant' && (message.toolCalls?.length ?? 0) > 0) ||
        message.role === 'tool',
    );
  }

  async function handleAgentLoopError(
    error: Error,
    billedUsage: { usage: TokenUsage; priceInCents: number; modelUsages: ModelUsage[] },
    agentLoopMessages: AiCoreMessage[],
  ) {
    try {
      if (
        generatedImageLifecycle.hasAcceptedImage() &&
        hasPersistableAgentLoopOutput(agentLoopMessages)
      ) {
        await persistAssistantMessage({
          ...billedUsage,
          agentLoopMessages,
          reasoningSummary: aiActivity.getReasoningSummary(),
        });
      } else {
        await persistEmptyAssistantMessage();
        await persistUsage(billedUsage);
      }
      await generatedImageLifecycle.cleanupUnpersisted();
    } catch (persistenceError) {
      logError('Error persisting failed agent loop usage:', persistenceError);
      await generatedImageLifecycle.cleanupUnpersisted();
    } finally {
      streamError(error);
    }
  }

  runAgentLoop({
    modelSelection,
    apiKeyId,
    messages: convertToAiCoreMessages(systemPrompt, messagesWithImages),
    toolRegistry: tools.toolRegistry,
    agentName: resolveAgentNameForTracing({ characterId, learningScenarioId, assistantId }),
    abortSignal: generationSignal,
    onTextChunk: update,
    onReasoningSummary: aiActivity.onReasoningSummary,
    onToolCalls: aiActivity.onToolCalls,
    onToolResult: (event) => {
      aiActivity.onToolResult(event);
      generatedImageLifecycle.recordToolResult(event);
    },
    hasMeaningfulToolResult: (event) => generatedImageLifecycle.hasMeaningfulToolOutput(event),
    onComplete: async ({ usage, priceInCents, modelUsages, agentLoopMessages }) => {
      try {
        aiActivity.finish();
        await persistAssistantMessage({
          usage,
          priceInCents,
          modelUsages,
          agentLoopMessages,
          reasoningSummary: aiActivity.getReasoningSummary(),
        });
        done();
      } catch (error) {
        logError('Error during agent loop completion:', error);
        await generatedImageLifecycle.cleanupUnpersisted();
        streamError(error instanceof Error ? error : new Error('Unknown error'));
      }
    },
    onError: (error, billedUsage) => handleAgentLoopError(error, billedUsage, []),
    onAgentLoopError: handleAgentLoopError,
  });

  return {
    stream,
    messageId: assistantMessageId,
  };
}
