import { TokenPointsExceededError } from '@ais-chat/ai-core';
import type { ModelUsage } from '@ais-chat/ai-core/chat/types';
import {
  dbDeleteRegeneratedConversationMessage,
  dbGetConversationAndMessages,
  dbGetOrCreateConversation,
  dbInsertChatContent,
} from '@shared/db/functions/chat';
import { dbDeleteConversationByIdAndUserId } from '@shared/db/functions/conversation';
import { dbGetFederalStateWithApiKeyIdWithResult } from '@shared/db/functions/federal-state';
import {
  dbDeleteFileAndDetachFromConversation,
  dbDetachFilesFromConversationMessages,
  linkFilesToConversation,
} from '@shared/db/functions/files';
import { dbInsertConversationUsage } from '@shared/db/functions/token-usage';
import { NotFoundError } from '@shared/error';
import { getAvailableImageModelsForFederalState } from '@shared/image-generation/image-generation-service';
import { logError } from '@shared/logging';
import {
  constructNewMessageEvent,
  constructTokenBudgetExceededEvent,
  sendRabbitmqEvent,
} from '@shared/rabbitmq';
import { deleteFileFromS3, getReadOnlySignedUrl } from '@shared/s3';
import { userHasReachedTokenPointsLimit } from '@shared/users/usage';
import { ImageStyle } from '@shared/utils/chat';
import { generateUUID } from '@shared/utils/uuid';

import { getSafetyModel } from '@/app/api/utils/utils';
import { getUser, userHasCompletedTraining } from '@/auth/utils';
import { ImageGenerationOptions } from '@/components/image-generation/image-generation-types';
import {
  generateAndStoreImage,
  prepareImageGenerationOptions,
} from '@/utils/images/generated-image-service';
import { checkProductAccess } from '@/utils/vidis/access';

/**
 * Creates a new conversation for image generation
 * Returns the conversation ID without generating the image yet
 */
async function createImageConversation(prompt: string): Promise<string> {
  const user = await getUser();

  // Create a new conversation
  const newConversationId = generateUUID();
  const conversation = await dbGetOrCreateConversation({
    conversationId: newConversationId,
    userId: user.id,
    type: 'image-generation',
    name: prompt,
  });

  if (!conversation) {
    throw new Error('Failed to create conversation');
  }

  return conversation.id;
}

/**
 * Generates an image within an existing conversation using the image generation service
 * Combines the conversation management with the actual image generation API
 */
export async function handleImageGeneration({
  prompt,
  modelId,
  style,
  userId,
  federalStateId,
  options,
  inputFileIds = [],
  conversationId: existingConversationId,
}: {
  prompt: string;
  modelId: string;
  style?: ImageStyle;
  userId: string;
  federalStateId: string;
  options: ImageGenerationOptions;
  inputFileIds?: string[];
  conversationId?: string;
}) {
  const imageModels = await getAvailableImageModelsForFederalState({ federalStateId });
  const model = imageModels.find((imageModel) => imageModel.id === modelId);
  if (!model) {
    throw new NotFoundError('Could not find image generation model for federal state');
  }

  if (!prompt || prompt.trim().length === 0) {
    throw new Error('Prompt is required');
  }

  const generationOptions = await prepareImageGenerationOptions({
    model,
    aspectRatio: options.aspectRatio,
    inputFileIds,
    userId,
  });

  let conversationId: string | undefined;
  let generatedFile: Awaited<ReturnType<typeof generateAndStoreImage>> | undefined;
  let generatedUserMessageId: string | undefined;
  let generatedAssistantMessageId: string | undefined;
  let baseOrderNumber = 0;
  const isExistingConversation = existingConversationId !== undefined;

  try {
    if (isExistingConversation) {
      const existing = await dbGetConversationAndMessages({
        conversationId: existingConversationId,
        userId,
      });
      if (!existing || existing.conversation.type !== 'image-generation') {
        throw new NotFoundError('Image generation conversation not found');
      }
      conversationId = existing.conversation.id;
      baseOrderNumber = existing.messages.reduce(
        (max, msg) => (msg.orderNumber > max ? msg.orderNumber : max),
        0,
      );
    } else {
      conversationId = await createImageConversation(prompt);
    }

    const userOrderNumber = baseOrderNumber + 1;
    const assistantOrderNumber = baseOrderNumber + 2;

    // Construct the full prompt with style prompt if provided
    let fullPrompt = prompt;
    if (style && style.prompt) {
      fullPrompt = `${prompt}. Style: ${style.prompt}`;
    }

    // Store user prompt as a message
    const userMessage = await dbInsertChatContent({
      conversationId: conversationId,
      role: 'user',
      userId: userId,
      content: prompt,
      modelName: model.name,
      orderNumber: userOrderNumber,
      parameters: { imageStyle: style?.name, aspectRatio: options.aspectRatio },
    });

    if (!userMessage) {
      throw new Error('Failed to create user message');
    }
    generatedUserMessageId = userMessage.id;

    if (inputFileIds.length > 0) {
      await linkFilesToConversation({
        conversationMessageId: userMessage.id,
        conversationId,
        fileIds: inputFileIds,
      });
    }

    const { apiKeyId, reportUsage } = await prepareImageBilling(conversationId);
    const safetyModel = await getSafetyModel();
    generatedFile = await generateAndStoreImage({
      modelId: model.id,
      prompt: fullPrompt.trim(),
      apiKeyId,
      options: generationOptions,
      safetyModelName: safetyModel?.name,
      reportUsage,
      userId,
    });
    const { fileId, key } = generatedFile;

    // Store generated image as assistant message
    const assistantMessage = await dbInsertChatContent({
      conversationId: conversationId,
      role: 'assistant',
      content: '', // No content needed since we're using file attachment
      orderNumber: assistantOrderNumber,
      modelName: model.name,
      parameters: style ? { imageStyle: style.name } : undefined,
      userId,
    });

    if (!assistantMessage) {
      throw new Error('Failed to create assistant message');
    }
    generatedAssistantMessageId = assistantMessage.id;

    // Link the image file to the assistant message
    await linkFilesToConversation({
      conversationMessageId: assistantMessage.id,
      conversationId: conversationId,
      fileIds: [fileId],
    });

    // Get signed URL for immediate return (still needed for UI display)
    const signedUrl = await getReadOnlySignedUrl({
      key,
      attachment: false,
    });

    // Return the image URL
    return {
      imageUrl: signedUrl,
      conversationId,
      fileId,
      assistantMessageId: assistantMessage.id,
      userMessageId: userMessage.id,
    };
  } catch (error) {
    logError('Image generation failed', error);
    if (generatedFile) {
      await Promise.allSettled([
        deleteFileFromS3({ key: generatedFile.key }),
        dbDeleteFileAndDetachFromConversation([generatedFile.fileId]),
      ]).then((results) => {
        for (const result of results) {
          if (result.status === 'rejected') {
            logError('Error cleaning up generated image file:', result.reason);
          }
        }
      });
    }

    if (conversationId !== undefined) {
      try {
        if (isExistingConversation) {
          await dbDetachFilesFromConversationMessages(
            [generatedUserMessageId, generatedAssistantMessageId].filter(
              (messageId): messageId is string => messageId !== undefined,
            ),
          );
          await dbDeleteRegeneratedConversationMessage({
            conversationId,
            orderNumber: baseOrderNumber,
          });
        } else {
          await dbDeleteConversationByIdAndUserId({ conversationId, userId });
        }
      } catch (deletionError) {
        logError('Error cleaning up failed image generation:', deletionError);
      }
    }
    throw error instanceof Error
      ? error
      : new Error('Unknown error occurred during image generation');
  }
}

async function prepareImageBilling(conversationId: string) {
  const [user, hasCompletedTraining] = await Promise.all([getUser(), userHasCompletedTraining()]);
  const productAccess = checkProductAccess({ ...user, hasCompletedTraining });

  if (!productAccess.hasAccess) {
    throw new Error(productAccess.errorType || 'Access denied');
  }

  const [federalStateError, federalStateObject] = await dbGetFederalStateWithApiKeyIdWithResult({
    federalStateId: user.federalState.id,
  });

  if (federalStateError !== null) {
    throw new Error(federalStateError.message);
  }

  // Get conversation for RabbitMQ event
  const conversation = await dbGetOrCreateConversation({
    conversationId,
    userId: user.id,
  });

  const tokenPointsLimitReached = await userHasReachedTokenPointsLimit({ user });

  if (tokenPointsLimitReached) {
    if (conversation) {
      await sendRabbitmqEvent(constructTokenBudgetExceededEvent({ user }));
    }

    throw new TokenPointsExceededError();
  }

  async function reportUsage({ modelId, usage, priceInCents, provider, modelName }: ModelUsage) {
    const { promptTokens, completionTokens } = usage;
    await dbInsertConversationUsage({
      conversationId,
      userId: user.id,
      modelId,
      promptTokens,
      completionTokens,
      costsInCent: priceInCents,
    });

    if (conversation) {
      await sendRabbitmqEvent(
        constructNewMessageEvent({
          user,
          promptTokens,
          completionTokens,
          costsInCent: priceInCents,
          provider,
          modelName,
          anonymous: false,
          conversation,
        }),
      );
    }
  }

  return { apiKeyId: federalStateObject.apiKeyId, reportUsage };
}
