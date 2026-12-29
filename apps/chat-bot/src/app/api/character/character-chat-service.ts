import {
  type ModelUsage,
  runAgentLoop,
  SharedChatExpiredError,
  TokenPointsExceededError,
  type TokenUsage,
} from '@ais-chat/ai-core';
import {
  dbGetCharacterByIdAndInviteCode,
  dbUpdateTokenUsageByCharacterChatId,
} from '@shared/db/functions/character';
import {
  dbGetRelatedCharacterFiles,
  linkFileToSharedChatConversation,
} from '@shared/db/functions/files';
import { NotFoundError } from '@shared/error';
import { logError } from '@shared/logging';
import {
  constructNewMessageEvent,
  constructTokenBudgetExceededEvent,
  sendRabbitmqEvent,
} from '@shared/rabbitmq';
import {
  sharedCharacterChatHasReachedTokenPointsLimit,
  sharedChatHasExpired,
  userHasReachedTokenPointsLimit,
} from '@shared/users/usage';

import { getUserAndContextByUserId } from '@/auth/utils';
import { ChatMessage, SendMessageResult } from '@/types/chat';
import { TOOL_NAMES } from '@/types/tool-names';
import { createTextStream } from '@/utils/streaming';
import { checkProductAccess } from '@/utils/vidis/access';

import { createAiActivityStream } from '../chat/ai-activity-stream';
import { buildTools } from '../chat/build-tools';
import { prepareAgentMessages } from '../chat/prepare-agent-messages';
import {
  annotateMessageAttachmentNames,
  convertToAiCoreMessages,
  limitChatHistory,
} from '../chat/utils';
import { isWebSearchEnabledForEntity } from '../chat/websearch';
import { ingestWebContent } from '../rag/ingestWebContent';
import { prepareSharedChatConversation } from '../shared-chat/shared-chat-conversation-service';
import { combineSharedRelatedFiles } from '../shared-chat/shared-chat-file-service';
import { getSharedChatImageGeneration } from '../shared-chat/shared-chat-image-generation';
import { resolveAgentNameForTracing } from '../utils/agent-name';
import { extractUrls } from '../utils/extract-urls';
import { getChatModelSelection } from '../utils/model-circuit-breaker';
import { getModelAndApiKeyWithResult, getSafetyModel } from '../utils/utils';
import { constructCharacterSystemPrompt } from './system-prompt';

/**
 * Sends a character chat message and streams the response.
 */
export async function sendCharacterMessage({
  characterId,
  inviteCode,
  userMessage,
  fileIds,
  sharedSessionId,
}: {
  characterId: string;
  inviteCode: string;
  userMessage: ChatMessage;
  fileIds?: string[];
  sharedSessionId?: string;
}): Promise<SendMessageResult> {
  // Get character
  const character = await dbGetCharacterByIdAndInviteCode({ id: characterId, inviteCode });
  if (character === undefined || character.startedBy === null || character.suspended) {
    throw new NotFoundError('Character not found');
  }

  // Get teacher user context
  const teacherUserAndContext = await getUserAndContextByUserId({ userId: character.startedBy });
  const productAccess = checkProductAccess(teacherUserAndContext);

  if (!productAccess.hasAccess) {
    throw new Error(productAccess.errorType);
  }

  if (teacherUserAndContext.userRole !== 'teacher') {
    throw new Error('The user assigned to this chat is not a teacher');
  }

  // Get model and API key
  const [error, modelAndApiKey] = await getModelAndApiKeyWithResult({
    modelId: character.modelId,
    federalStateId: teacherUserAndContext.federalState.id,
  });

  if (error !== null) {
    throw new Error(error.message);
  }

  const { model: definedModel, apiKeyId } = modelAndApiKey;
  const modelSelection = await getChatModelSelection({
    model: definedModel,
    federalStateId: teacherUserAndContext.federalState.id,
  });
  const safetyModel = await getSafetyModel();

  // Check expiry
  if (sharedChatHasExpired(character)) {
    throw new SharedChatExpiredError();
  }

  // Check limits
  const [sharedChatLimitReached, tokenPointsLimitReached] = await Promise.all([
    sharedCharacterChatHasReachedTokenPointsLimit({
      user: teacherUserAndContext,
      character,
    }),
    userHasReachedTokenPointsLimit({ user: teacherUserAndContext }),
  ]);

  if (tokenPointsLimitReached) {
    await sendRabbitmqEvent(constructTokenBudgetExceededEvent({ user: teacherUserAndContext }));
  }

  if (sharedChatLimitReached || tokenPointsLimitReached) {
    throw new TokenPointsExceededError();
  }

  const sharedChatConversation = await prepareSharedChatConversation({
    sharedSessionId,
    inviteCode,
    entityType: 'character',
    entityId: character.id,
    initialMessage: character.initialMessage,
    userMessage,
    fileIds,
  });

  // Get related files and web sources
  const relatedFileEntities = await combineSharedRelatedFiles({
    relatedFileEntities: await dbGetRelatedCharacterFiles(character.id),
    fileIds: sharedChatConversation.fileIds ?? fileIds,
    sharedSessionId,
    userMessageId: userMessage.id,
  });
  const urls = extractUrls({
    character,
  });
  const { processedUrls } = await ingestWebContent({
    urls,
    federalStateId: teacherUserAndContext.federalState.id,
  });

  const allowWebTools = isWebSearchEnabledForEntity(character);

  // Prune messages
  const prunedMessages = limitChatHistory(
    annotateMessageAttachmentNames(sharedChatConversation.messages, relatedFileEntities),
  );

  const imageGeneration = await getSharedChatImageGeneration({
    federalState: teacherUserAndContext.federalState,
    entity: character,
    messages: sharedChatConversation.messages,
  });
  let generatedImageLink: Promise<string | undefined> | undefined;

  const messagesWithImages = await prepareAgentMessages({
    messages: prunedMessages,
    relatedFileEntities,
    model: definedModel,
    modelSelection,
    safetyModelName: safetyModel?.name,
    apiKeyId,
  });

  const { stream, signal: generationSignal, update, done, error: streamError } = createTextStream();
  const assistantMessageId = crypto.randomUUID();

  const tools = buildTools({
    user: teacherUserAndContext,
    characterId: character.id,
    webSearchSettings: character,
    relatedFileEntities,
    attachedLinks: character.attachedLinks,
    sourceUrls: processedUrls,
    allowWebTools,
    modelSelection,
    apiKeyId,
    imageModel: imageGeneration.imageModel,
    sharedSession: { sharedSessionId: sharedChatConversation.sharedSessionId },
  });

  const aiActivity = createAiActivityStream(update, { hideSensitiveDetails: true });

  // Build system prompt
  const systemPrompt = constructCharacterSystemPrompt({
    character,
    activeToolDefinitions: Object.values(tools.toolRegistry).map((entry) => entry.definition),
    imageGeneration: imageGeneration.promptState,
  });

  const persistUsage = async ({
    usage,
    priceInCents,
    modelUsages,
  }: {
    usage: TokenUsage;
    priceInCents: number;
    modelUsages: ModelUsage[];
  }) => {
    if (modelUsages.length === 0) {
      return;
    }

    // Agentic requests can invoke several models across iterations. Persist each usage
    // entry separately so pricing and reporting stay associated with the serving model.
    await Promise.all(
      modelUsages.map((modelUsage) =>
        dbUpdateTokenUsageByCharacterChatId({
          modelId: modelUsage.modelId,
          completionTokens: modelUsage.usage.completionTokens,
          promptTokens: modelUsage.usage.promptTokens,
          characterId: character.id,
          userId: teacherUserAndContext.id,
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
        user: teacherUserAndContext,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        costsInCent: priceInCents,
        provider,
        modelName,
        anonymous: true,
        character,
      }),
    );
  };

  runAgentLoop({
    modelSelection,
    apiKeyId,
    messages: convertToAiCoreMessages(systemPrompt, messagesWithImages),
    toolRegistry: tools.toolRegistry,
    agentName: resolveAgentNameForTracing({ characterId: character.id }),
    abortSignal: generationSignal,
    onTextChunk: (delta) => {
      update(delta);
    },
    onReasoningSummary: aiActivity.onReasoningSummary,
    onToolCalls: aiActivity.onToolCalls,
    onToolResult: (event) => {
      if (
        event.name === TOOL_NAMES.generateImage &&
        'fileId' in event.result &&
        typeof event.result.fileId === 'string'
      ) {
        const fileId = event.result.fileId;
        // Tied now so the image can be loaded and cleaned up even if saving the answer fails.
        generatedImageLink = linkFileToSharedChatConversation({
          fileId,
          conversationId: sharedChatConversation.sharedSessionId,
        }).then(
          () => fileId,
          (linkError: unknown) => {
            logError('Error tying the generated image to the shared chat session:', linkError);
            return undefined;
          },
        );
      }
      aiActivity.onToolResult(event);
    },
    onComplete: async ({ usage, priceInCents, modelUsages, agentLoopMessages }) => {
      try {
        aiActivity.finish();
        const generatedImageId = await generatedImageLink;
        // The API key was already charged, even if saving the answer fails.
        await sharedChatConversation
          .persistResponse({
            assistantMessageId,
            agentLoopMessages,
            reasoningSummary: aiActivity.getReasoningSummary(),
            generatedImageId,
          })
          .finally(() => persistUsage({ usage, priceInCents, modelUsages }));
        done();
      } catch (error) {
        logError('Error persisting shared character chat completion:', error);
        streamError(error instanceof Error ? error : new Error('Unknown error'));
      }
    },
    onError: async (error, billedUsage) => {
      logError('Error during character chat streaming:', error);
      try {
        await persistUsage(billedUsage);
      } catch (persistenceError) {
        logError('Error persisting failed character chat usage:', persistenceError);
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
