import { generateImageWithBilling } from '@ais-chat/ai-core';
import type {
  ImageGenerationInputImage,
  ImageGenerationRequestOptions,
} from '@ais-chat/ai-core/images/types';
import type { LlmModel } from '@ais-chat/api-database';
import { dbInsertFile } from '@shared/db/functions/files';
import { dbInsertConversationUsage } from '@shared/db/functions/token-usage';
import type { FileMetadata } from '@shared/db/schema';
import { logError } from '@shared/logging';
import { constructNewMessageEvent, sendRabbitmqEvent } from '@shared/rabbitmq';
import { uploadFileToS3 } from '@shared/s3';
import type { ImageAspectRatioPreset } from '@shared/utils/chat';

import type { getUser } from '@/auth/utils';

import { fetchInputImages, validateInputFiles } from './image-generation-input-files';

type ImageUser = Awaited<ReturnType<typeof getUser>>;

export function getImageSize({
  model,
  aspectRatio,
}: {
  model: LlmModel;
  aspectRatio: ImageAspectRatioPreset;
}): string {
  return model.imageGenerationConfig?.aspectRatio?.[aspectRatio] ?? 'auto';
}

export async function loadInputImages({
  model,
  inputFileIds,
  userId,
}: {
  model: LlmModel;
  inputFileIds: string[];
  userId: string;
}): Promise<ImageGenerationInputImage[]> {
  validateInputFiles({ model, inputFileIds });
  return fetchInputImages({ inputFileIds, userId });
}

/**
 * Generates an image and records its usage. Nothing is charged when the provider fails.
 */
export async function generateImageWithUsage({
  prompt,
  model,
  conversationId,
  user,
  apiKeyId,
  options,
  getSafetyModelName,
  conversation,
}: {
  prompt: string;
  model: LlmModel;
  conversationId: string;
  user: ImageUser;
  apiKeyId: string;
  options: ImageGenerationRequestOptions;
  getSafetyModelName?: () => Promise<string | undefined>;
  conversation?: { id: string; characterId: string | null };
}) {
  try {
    const safetyModelName = await getSafetyModelName?.();
    const result = await generateImageWithBilling(
      model.id,
      prompt,
      apiKeyId,
      options,
      safetyModelName,
    );

    const costsInCent = result.priceInCents;

    await dbInsertConversationUsage({
      conversationId,
      userId: user.id,
      modelId: model.id,
      completionTokens: 0, // Images don't have completion tokens
      promptTokens: 0, // Images don't have prompt tokens
      costsInCent: costsInCent,
    });

    if (conversation) {
      await sendRabbitmqEvent(
        constructNewMessageEvent({
          user,
          promptTokens: 0, // Images don't use tokens
          completionTokens: 0, // Images don't use tokens
          costsInCent: costsInCent,
          provider: result.provider,
          modelName: result.modelName,
          anonymous: false,
          conversation,
        }),
      );
    }

    return result;
  } catch (error) {
    logError('Image generation failed', { error });
    throw error instanceof Error
      ? error
      : new Error('Internal server error during image generation');
  }
}

export async function uploadGeneratedImage({
  fileId,
  imageBuffer,
}: {
  fileId: string;
  imageBuffer: Buffer;
}) {
  await uploadFileToS3({
    key: `message_attachments/${fileId}`,
    body: imageBuffer,
    contentType: 'image/png',
  });
}

export async function insertGeneratedImageFile({
  fileId,
  imageBuffer,
  userId,
  metadata,
}: {
  fileId: string;
  imageBuffer: Buffer;
  userId: string;
  metadata?: FileMetadata;
}) {
  await dbInsertFile({
    id: fileId,
    name: `generated_image_${Date.now()}.png`,
    size: imageBuffer.length,
    type: 'image/png',
    userId,
    metadata,
  });
}
