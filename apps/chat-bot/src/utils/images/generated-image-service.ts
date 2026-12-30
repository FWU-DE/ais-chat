import { generateImageWithBilling } from '@ais-chat/ai-core';
import type { ModelUsage } from '@ais-chat/ai-core/chat/types';
import type { ImageGenerationRequestOptions } from '@ais-chat/ai-core/images/types';
import type { LlmModel } from '@ais-chat/api-database';
import type { FileMetadata } from '@shared/db/schema';
import { storeImageAttachment } from '@shared/files/fileService';
import type { ImageAspectRatioPreset } from '@shared/utils/chat';

import { getImageContentType } from '@/utils/files/image-data';

import {
  fetchInputImages,
  type InputImageOwner,
  validateInputFiles,
} from './image-generation-input-files';

export type ImageGenerationModel = Pick<
  LlmModel,
  'id' | 'imageGenerationConfig' | 'supportedImageFormats'
>;

export async function prepareImageGenerationOptions(
  params: {
    model: ImageGenerationModel;
    aspectRatio: ImageAspectRatioPreset;
    inputFileIds: string[];
  } & InputImageOwner,
) {
  const { model, aspectRatio, inputFileIds } = params;
  validateInputFiles({ model, inputFileIds });
  return {
    size: model.imageGenerationConfig?.aspectRatio?.[aspectRatio] ?? 'auto',
    inputImages: await fetchInputImages(
      'sharedSessionId' in params
        ? { inputFileIds, sharedSessionId: params.sharedSessionId }
        : { inputFileIds, userId: params.userId },
    ),
  };
}

export async function generateAndStoreImage({
  modelId,
  prompt,
  apiKeyId,
  options,
  safetyModelName,
  reportUsage,
  userId,
  metadata,
}: {
  modelId: string;
  prompt: string;
  apiKeyId: string;
  options: ImageGenerationRequestOptions;
  safetyModelName?: string;
  reportUsage: (usage: ModelUsage) => void | Promise<void>;
  /** `null` for images that belong to a shared chat session. */
  userId: string | null;
  metadata?: FileMetadata;
}) {
  const image = await generateImageWithBilling(modelId, prompt, apiKeyId, options, safetyModelName);

  // The API key has already been charged, even if validation or storage fails.
  await reportUsage({
    modelId,
    usage: { completionTokens: 0, promptTokens: 0, totalTokens: 0 },
    priceInCents: image.priceInCents,
    provider: image.provider,
    modelName: image.modelName,
  });

  const data = image.data[0];
  if (!data) {
    throw new Error('No image data received from API');
  }

  // We expect PNG from the current default model. Earlier Vertex AI models didn't
  // let us choose the output format, so we also accept JPEG and WebP.
  const format = image.output_format ?? 'png';
  if (!['png', 'jpeg', 'webp'].includes(format)) {
    throw new Error(`Unsupported generated image format: ${format}`);
  }

  return storeImageAttachment({
    buffer: Buffer.from(data, 'base64'),
    name: `generated_image_${Date.now()}.${format}`,
    type: getImageContentType(format),
    userId,
    metadata,
  });
}
