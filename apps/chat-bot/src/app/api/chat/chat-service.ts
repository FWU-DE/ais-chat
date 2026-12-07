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
import { joinAgentLoopTexts } from '@shared/conversation/merge-tool-call-text';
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
  ConversationGeneratedImage,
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
import { cnanoid } from '@shared/random/randomService';
import { deleteFileFromS3, uploadFileToS3 } from '@shared/s3';
import { userHasReachedTokenPointsLimit } from '@shared/users/usage';

import { UserAndContext } from '@/auth/types';
import { ChatMessage, SendMessageResult } from '@/types/chat';
import { TOOL_NAMES } from '@/types/tool-names';
import { convertMessageModelToMessage } from '@/utils/chat/messages';
import { getDocumentAttachmentReference } from '@/utils/files/document-images';
import { deepEqual } from '@/utils/object';
import { createTextStream, encodeChatStreamEvent } from '@/utils/streaming';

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
  type GeneratedImageToolOptions,
  generatedImageToolResultSchema,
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

  const {
    stream,
    signal: generationSignal,
    update,
    done,
    error: streamError,
  } = createTextStream({ requestSignal });

  const stagedGeneratedImages = new Map<
    string,
    { fileId: string; data: Buffer; altText: string }
  >();

  const imageGenerationAllowed =
    user.userRole === 'teacher' &&
    user.federalState.featureToggles.isImageGenerationEnabled === true &&
    activeConversation.type === 'chat' &&
    activeConversation.characterId === null &&
    activeConversation.learningScenarioId === null &&
    activeConversation.assistantId === null;
  let imageGeneration: GeneratedImageToolOptions | undefined;

  if (imageGenerationAllowed) {
    const availableImageModels = await getAvailableImageModelsForFederalState({
      federalStateId: user.federalState.id,
    });
    const imageModel = await getDefaultImageModel({
      imageModels: availableImageModels,
      federalStateId: user.federalState.id,
    });

    if (imageModel) {
      const [imageModelError, imageModelAndApiKey] = await getModelAndApiKeyWithResult({
        modelId: imageModel.id,
        federalStateId: user.federalState.id,
      });

      if (imageModelError === null) {
        const references = await dbGetRecentOwnedConversationImages({
          conversationId: activeConversation.id,
          userId: user.id,
          limit: 4,
        });
        imageGeneration = {
          user,
          conversation: activeConversation,
          model: imageModel,
          apiKeyId: imageModelAndApiKey.apiKeyId,
          safetyModelName: safetyModel?.name,
          references,
          stageImage: async ({ data, altText }) => {
            const fileId = `file_generated_${cnanoid()}`;
            await uploadFileToS3({
              key: `message_attachments/${fileId}`,
              body: data,
              contentType: 'image/png',
            });
            stagedGeneratedImages.set(fileId, { fileId, data, altText });
            return { fileId };
          },
        };
      }
    }
  }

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
  const generatedImageRecords = new Map<
    string,
    ConversationGeneratedImage & { toolCallId: string; reference: string; markdown: string }
  >();
  let generatedImagesPersisted = false;

  async function cleanupUnpersistedGeneratedImages() {
    if (generatedImagesPersisted) {
      return;
    }

    const results = await Promise.allSettled(
      Array.from(stagedGeneratedImages.keys(), (fileId) =>
        deleteFileFromS3({ key: `message_attachments/${fileId}` }),
      ),
    );
    for (const result of results) {
      if (result.status === 'rejected') {
        logError('Error cleaning up staged generated image:', result.reason);
      }
    }
    stagedGeneratedImages.clear();
  }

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
    const generatedImageEntries = Array.from(generatedImageRecords.entries()).filter(([fileId]) =>
      stagedGeneratedImages.has(fileId),
    );
    if (generatedImageEntries.length > 1) {
      throw new Error('Only one generated image can be persisted per assistant response');
    }
    // Persist tool call/result messages and the final assistant message in one query
    const messagesToInsert: InsertConversationMessageModel[] = agentLoopMessages.map(
      (msg, index) => ({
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
        parameters: null,
        isLegacyAggregatedContent: false,
      }),
    );

    if (generatedImageEntries.length === 1) {
      const [fileId, recordedImage] = generatedImageEntries[0]!;
      const expectedReference = getDocumentAttachmentReference(fileId);
      if (recordedImage.fileId !== fileId || recordedImage.reference !== expectedReference) {
        throw new Error('Generated image tool result does not match its staged file');
      }
      const referencePattern = new RegExp(
        `!\\[((?:\\\\.|[^\\]])*)\\]\\(${expectedReference.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}(?:\\s+"[^"]*")?\\)`,
        'g',
      );
      let foundReference = false;
      for (const message of messagesToInsert) {
        if (message.role !== 'assistant') {
          continue;
        }
        message.content = message.content.replace(referencePattern, () => {
          if (foundReference) {
            return '';
          }
          foundReference = true;
          return recordedImage.markdown;
        });
      }
      if (!foundReference) {
        const toolBoundaryIndex = agentLoopMessages.findIndex((message) =>
          message.toolCalls?.some((call) => call.id === recordedImage.toolCallId),
        );
        const callMessage = messagesToInsert[toolBoundaryIndex];
        if (callMessage) {
          callMessage.content = joinAgentLoopTexts([callMessage.content, recordedImage.markdown]);
        } else {
          const finalMessage = messagesToInsert[finalMessageIndex];
          if (!finalMessage) {
            throw new Error('Generated image assistant message is missing');
          }
          finalMessage.content = joinAgentLoopTexts([finalMessage.content, recordedImage.markdown]);
        }
      }
      const mergedDisplayText = joinAgentLoopTexts(
        messagesToInsert
          .filter(
            (message, index) =>
              message.role === 'assistant' &&
              (index === finalMessageIndex || (message.toolCalls?.length ?? 0) > 0),
          )
          .map((message) => message.content),
      );
      const generatedImage: ConversationGeneratedImage = {
        fileId,
        altText: recordedImage.altText,
      };
      const finalMessage = messagesToInsert[finalMessageIndex];
      if (!finalMessage) {
        throw new Error('Generated image assistant message is missing');
      }
      finalMessage.parameters = { generatedImage };

      const stagedImage = stagedGeneratedImages.get(fileId);
      if (!stagedImage) {
        throw new Error('Generated image bytes were not staged');
      }
      await dbInsertGeneratedImageFile({
        messages: messagesToInsert,
        image: {
          fileId,
          name: `generated_image_${Date.now()}.png`,
          size: stagedImage.data.length,
          type: 'image/png',
          conversationMessageId: assistantMessageId,
        },
      });
      generatedImagesPersisted = true;

      // Stream only after the assistant messages, file row, mapping, and metadata are durable.
      update(
        encodeChatStreamEvent({ type: 'generated_image', fileId, content: mergedDisplayText }),
      );
    } else {
      await dbInsertChatContentBatch(messagesToInsert);
    }

    await cleanupUnpersistedGeneratedImages();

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
      if (hasPersistableAgentLoopOutput(agentLoopMessages)) {
        await persistAssistantMessage({
          ...billedUsage,
          agentLoopMessages,
          reasoningSummary: aiActivity.getReasoningSummary(),
        });
      } else {
        await persistEmptyAssistantMessage();
        await persistUsage(billedUsage);
      }
      await cleanupUnpersistedGeneratedImages();
    } catch (persistenceError) {
      logError('Error persisting failed agent loop usage:', persistenceError);
      await cleanupUnpersistedGeneratedImages();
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
      if (event.name !== TOOL_NAMES.generateImage) {
        return;
      }
      const result = generatedImageToolResultSchema.safeParse(event.result);
      if (result.success && stagedGeneratedImages.has(result.data.fileId)) {
        const { fileId, imageReference, markdown, altText } = result.data;
        const stagedImage = stagedGeneratedImages.get(fileId);
        const escapedAltText = altText
          .replaceAll('\\', '\\\\')
          .replaceAll('[', '\\[')
          .replaceAll(']', '\\]')
          .replaceAll('\n', ' ')
          .replaceAll('\r', ' ');
        if (
          !stagedImage ||
          stagedImage.altText !== altText ||
          imageReference !== getDocumentAttachmentReference(fileId) ||
          markdown !== `![${escapedAltText}](${imageReference})`
        ) {
          return;
        }
        generatedImageRecords.set(fileId, {
          fileId,
          altText,
          toolCallId: event.toolCallId,
          reference: imageReference,
          markdown,
        });
      }
    },
    hasMeaningfulToolResult: (event) => {
      if (event.name !== TOOL_NAMES.generateImage) {
        return false;
      }
      const result = generatedImageToolResultSchema.safeParse(event.result);
      return (
        result.success &&
        stagedGeneratedImages.has(result.data.fileId) &&
        result.data.imageReference === getDocumentAttachmentReference(result.data.fileId)
      );
    },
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
        await cleanupUnpersistedGeneratedImages();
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
