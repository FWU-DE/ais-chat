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
  dbInsertChatContent,
  dbInsertChatContentBatch,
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
  LearningScenarioSelectModel,
} from '@shared/db/schema';
import type { ConversationMessageModel } from '@shared/db/types';
import { ForbiddenError, NotFoundError } from '@shared/error';
import { getImageModelsWithDefault } from '@shared/image-generation/image-generation-service';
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
import { getPersonalContextForChat } from '@shared/users/user-settings-service';

import { UserAndContext } from '@/auth/types';
import { ChatMessage, SendMessageResult } from '@/types/chat';
import { TOOL_NAMES } from '@/types/tool-names';
import { convertMessageModelToMessage } from '@/utils/chat/messages';
import { deepEqual } from '@/utils/object';
import { createTextStream } from '@/utils/streaming';

import { ingestWebContent } from '../rag/ingestWebContent';
import { resolveAgentNameForTracing } from '../utils/agent-name';
import { extractUrls } from '../utils/extract-urls';
import { getChatModelSelection } from '../utils/model-circuit-breaker';
import { getAuxiliaryModel, getModelAndApiKeyWithResult, getSafetyModel } from '../utils/utils';
import { createAiActivityStream } from './ai-activity-stream';
import { buildTools } from './build-tools';
import { prepareAgentMessages } from './prepare-agent-messages';
import { constructChatSystemPrompt } from './system-prompt';
import {
  countImageGenerationAttempts,
  resolveCustomChatImageGeneration,
} from './tools/generate-image-availability';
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
export async function sendChatMessage({
  conversationId,
  messages,
  modelId,
  characterId,
  learningScenarioId,
  assistantId,
  fileIds,
  user,
}: {
  conversationId: string;
  messages: ChatMessage[];
  modelId: string;
  characterId?: string;
  learningScenarioId?: string;
  assistantId?: string;
  fileIds?: string[];
  user: UserAndContext;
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

  const isNormalChat =
    activeConversation.type === 'chat' && !characterId && !learningScenarioId && !assistantId;
  // The help assistant has no editor, so it never offers images.
  const customChat =
    activeAssistant?.id === HELP_MODE_ASSISTANT_ID
      ? undefined
      : (activeCharacter ?? activeLearningScenario ?? activeAssistant);
  const isImageGenerationEnabled =
    user.federalState.featureToggles.isImageGenerationEnabled === true;
  const needsImageModel =
    activeConversation.type === 'chat' &&
    isImageGenerationEnabled &&
    (isNormalChat || customChat?.isImageGenerationEnabled === true);
  const defaultImageModel = needsImageModel
    ? (await getImageModelsWithDefault(user.federalState.id)).defaultImageModel
    : undefined;
  // Assistants have no image limit; characters and learning scenarios apply it in every chat.
  const imageGenerationLimit = (activeCharacter ?? activeLearningScenario)?.imageGenerationLimit;
  const customChatImageGeneration =
    customChat !== undefined
      ? resolveCustomChatImageGeneration({
          isFeatureEnabled: isImageGenerationEnabled,
          isOptionEnabled: customChat.isImageGenerationEnabled,
          imageModel: defaultImageModel,
          limit: imageGenerationLimit,
          attempts: countImageGenerationAttempts(activeConversationMessages),
        })
      : undefined;
  const imageModel = isNormalChat ? defaultImageModel : customChatImageGeneration?.imageModel;

  const messagesWithImages = await prepareAgentMessages({
    messages: prunedMessages,
    includeEarlierImageIds: imageModel !== undefined,
    relatedFileEntities,
    model: definedModel,
    modelSelection,
    safetyModelName: safetyModel?.name,
    apiKeyId,
  });

  // The personal context is only used in the general chat and is read per message,
  // so changes apply from the next message on. Loaded before the stream is created, so a
  // failure here doesn't leave a started stream behind.
  const isGeneralChat =
    activeCharacter === undefined &&
    activeLearningScenario === undefined &&
    activeAssistant === undefined;
  const personalContext = isGeneralChat
    ? await getPersonalContextForChat({
        userId: user.id,
        featureToggles: user.federalState.featureToggles,
      })
    : undefined;

  const { stream, signal: generationSignal, update, done, error: streamError } = createTextStream();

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
    imageModel,
  });
  const aiActivity = createAiActivityStream(update);
  let generatedImageId: string | undefined;

  // Build system prompt
  const systemPrompt = constructChatSystemPrompt({
    personalContext,
    character: activeCharacter,
    learningScenario: activeLearningScenario,
    assistant: activeAssistant,
    isTeacher: user.userRole === 'teacher',
    federalState: user.federalState,
    activeToolDefinitions: Object.values(tools.toolRegistry).map((entry) => entry.definition),
    imageGeneration: customChatImageGeneration?.promptState,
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

  async function persistAssistantMessage(agentLoopMessages: AiCoreMessage[]) {
    aiActivity.finish();
    const reasoningSummary = aiActivity.getReasoningSummary();
    const finalMessageIndex = agentLoopMessages.length - 1;
    // Persist tool call/result messages and the final assistant message in one query
    const messagesToInsert = agentLoopMessages.map((msg, index) => ({
      // The final assistant message gets the ID that was returned to the client for streaming
      ...(index === finalMessageIndex
        ? { id: assistantMessageId, reasoningSummary: reasoningSummary ?? null }
        : {}),
      content: msg.content,
      role: msg.role,
      userId: user.id,
      orderNumber: assistantMessageOrderNumber + index,
      modelName: definedModel.name,
      conversationId: activeConversation.id,
      toolCalls: msg.toolCalls ?? null,
      toolCallId: msg.toolCallId ?? null,
      isLegacyAggregatedContent: false,
    }));

    await dbInsertChatContentBatch(messagesToInsert);

    await linkGeneratedImage();

    if (messages.length <= 2 || activeConversation.name === null) {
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
  }

  async function linkGeneratedImage() {
    if (generatedImageId === undefined) {
      return;
    }
    await linkFilesToConversation({
      fileIds: [generatedImageId],
      conversationMessageId: assistantMessageId,
      conversationId: activeConversation.id,
    });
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
    await linkGeneratedImage();
  }

  runAgentLoop({
    modelSelection,
    apiKeyId,
    messages: convertToAiCoreMessages(systemPrompt, messagesWithImages),
    toolRegistry: tools.toolRegistry,
    agentName: resolveAgentNameForTracing({ characterId, learningScenarioId, assistantId }),
    abortSignal: generationSignal,
    onTextChunk: (delta: string) => {
      update(delta);
    },
    onReasoningSummary: aiActivity.onReasoningSummary,
    onToolCalls: aiActivity.onToolCalls,
    onToolResult: (event) => {
      const { name, result } = event;
      if (
        name === TOOL_NAMES.generateImage &&
        'fileId' in result &&
        typeof result.fileId === 'string'
      ) {
        generatedImageId = result.fileId;
      }
      aiActivity.onToolResult(event);
    },
    onComplete: async (result) => {
      try {
        // The API key was already charged, even if saving or linking the reply fails.
        await persistAssistantMessage(result.agentLoopMessages).finally(() => persistUsage(result));
        done();
      } catch (error) {
        logError('Error during agent loop completion:', error);
        streamError(error instanceof Error ? error : new Error('Unknown error'));
      }
    },
    onError: async (error: Error, billedUsage) => {
      try {
        await persistEmptyAssistantMessage().finally(() => persistUsage(billedUsage));
      } catch (persistenceError) {
        logError('Error saving failed reply or usage', persistenceError);
      } finally {
        streamError(error);
      }
    },
  });

  return {
    stream,
    messageId: assistantMessageId,
  };
}
