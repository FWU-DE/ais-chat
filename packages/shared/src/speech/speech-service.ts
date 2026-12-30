import {
  BIFROST_FALLBACK_PROVIDER,
  billPrecalculatedSpeechCostsToApiKey,
  generateSpeechById,
  MP3_MIME_TYPE,
  type SpeechMimeType,
} from '@ais-chat/ai-core';
import type { LlmModel } from '@ais-chat/api-database';
import { UserModel } from '@shared/auth/user-model';
import { getConversation } from '@shared/conversation/conversation-service';
import { dbGetFederalState } from '@shared/db/functions/federal-state';
import { dbGetSpeechModel } from '@shared/db/functions/llm-model';
import { dbInsertConversationUsage } from '@shared/db/functions/token-usage';
import { ConversationModel } from '@shared/db/types';
import { FederalStateModel } from '@shared/federal-states/types';
import { constructNewMessageEvent, sendRabbitmqEvent } from '@shared/rabbitmq';
import { getCachedSpeechPreview, setCachedSpeechPreview } from '@shared/speech/speech-cache';
import {
  runSpeechPipeline,
  SpeechStreamingPipelineParams,
} from '@shared/speech/streaming/speech-pipeline';

import { ChatSpeechStreamResult, SpeechTextUsage } from './types';
import { resolveSpeechVoice } from './utils';

type SpeechContext = {
  user: UserModel;
  // conversation is null for initial message
  conversation: ConversationModel | null;
};

/**
 * Generates a streaming speech response for a chat message.
 * This function handles loading the conversation context, running the speech pipeline,
 * and storing/reporting usage for the conversation.
 */
export async function generateChatSpeechStream({
  user,
  federalState,
  conversationId,
  text,
  voice,
  abortSignal,
}: {
  user: UserModel;
  federalState: FederalStateModel;
  conversationId?: string;
  text: string;
  voice?: string;
  abortSignal?: AbortSignal;
}): Promise<ChatSpeechStreamResult> {
  return runSpeechPipeline<SpeechContext>(
    {
      user,
      federalState,
      conversationId,
      input: text,
      voice,
      abortSignal,
    },
    {
      loadContext: async (params: SpeechStreamingPipelineParams) => {
        let conversation: ConversationModel | null = null;
        if (params.conversationId) {
          conversation = await getConversation({
            conversationId: params.conversationId,
            userId: params.user.id,
          });
        }
        return { user: params.user, conversation };
      },
      storeUsage: async (
        _params: SpeechStreamingPipelineParams,
        context: SpeechContext,
        model: LlmModel,
        result: ChatSpeechStreamResult,
      ) => {
        const costsInCent = await result.costsInCent;

        // we only store usage if there is an associated conversation
        // not true for initial messages
        if (context.conversation) {
          await dbInsertConversationUsage({
            conversationId: context.conversation.id,
            userId: user.id,
            modelId: model.id,
            completionTokens: 0,
            promptTokens: 0,
            costsInCent,
          });
        }

        const { apiKeyId } = await dbGetFederalState(federalState.id);
        if (apiKeyId) {
          await billPrecalculatedSpeechCostsToApiKey({
            apiKeyId,
            modelId: model.id,
            costsInCent,
          });
        }
      },
      storeTextUsage: async (
        _params: SpeechStreamingPipelineParams,
        context: SpeechContext,
        usage: SpeechTextUsage,
      ) => {
        // like speech usage, text usage is only stored for messages of an existing conversation
        if (!context.conversation) return;

        await dbInsertConversationUsage({
          conversationId: context.conversation.id,
          userId: user.id,
          modelId: usage.modelId,
          completionTokens: usage.completionTokens,
          promptTokens: usage.promptTokens,
          costsInCent: usage.costsInCent,
        });
        await sendRabbitmqEvent(
          constructNewMessageEvent({
            user: { ...user, federalState: { id: user.federalStateId } },
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            costsInCent: usage.costsInCent,
            provider: usage.provider,
            modelName: usage.modelName,
            anonymous: false,
            conversation: context.conversation,
          }),
        );
      },
      reportUsage: async (
        _params: SpeechStreamingPipelineParams,
        context: SpeechContext,
        model: LlmModel,
        result: ChatSpeechStreamResult,
      ) => {
        if (context.conversation) {
          await sendRabbitmqEvent(
            constructNewMessageEvent({
              user: { ...user, federalState: { id: user.federalStateId } },
              promptTokens: 0,
              completionTokens: 0,
              costsInCent: await result.costsInCent,
              provider: result.provider ?? BIFROST_FALLBACK_PROVIDER,
              modelName: result.modelName,
              anonymous: false,
              conversation: context.conversation,
            }),
          );
        }
      },
    },
  );
}

/**
 * Generates a speech preview where the user can test how a voice sounds.
 * It first checks the cache for an existing preview and returns it if available.
 * If not, it generates the speech preview using the configured speech model and caches the result.
 */
export async function generateSpeechPreview({
  text,
  voice,
}: {
  text: string;
  voice: string;
}): Promise<{
  buffer: Buffer<ArrayBufferLike>;
  contentType: SpeechMimeType;
}> {
  const speechModel = await dbGetSpeechModel();

  if (!speechModel) throw new Error('No speech model configured');

  const resolvedVoice = resolveSpeechVoice(speechModel, voice);

  const cached = await getCachedSpeechPreview(speechModel.id, resolvedVoice, text);
  if (cached !== undefined) {
    return {
      buffer: cached,
      contentType: MP3_MIME_TYPE,
    };
  }

  const { audioBuffer, mimeType } = await generateSpeechById({
    modelId: speechModel.id,
    text,
    voice: resolvedVoice,
  });

  await setCachedSpeechPreview(speechModel.id, resolvedVoice, text, audioBuffer);

  return {
    buffer: audioBuffer,
    contentType: mimeType,
  };
}
