import { generateImageWithBilling } from '@ais-chat/ai-core';
import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import type { ToolCall, ToolHandlerOptions, ToolOutcome } from '@ais-chat/ai-core/chat/types';
import type { LlmModel } from '@ais-chat/api-database';
import type { FileModel } from '@shared/db/schema';
import { logError } from '@shared/logging';
import { cnanoid } from '@shared/random/randomService';
import { imageAspectRatioPresetSchema } from '@shared/utils/chat';
import { z } from 'zod';

import {
  getImageSize,
  loadInputImages,
  persistGeneratedImage,
} from '@/app/(authed)/(chat-bot)/image-generation/generated-image-service';
import { TOOL_NAMES } from '@/types/tool-names';
import { parseJsonRecord } from '@/utils/chat/tool-result-parsing';
import { isImageFile } from '@/utils/files/generic';

import { parseGenericPersistedToolResult } from './parse-persisted-tool-result';
import type { ToolActivity, ToolDefinition, ToolRegistration } from './types';

const MAX_REFERENCE_IMAGES = 4;

export const generateImageArgsSchema = z.object({
  prompt: z.string().trim().min(1),
  aspectRatio: imageAspectRatioPresetSchema.nullish(),
  referenceFileIds: z.array(z.string()).nullish(),
});

export type GenerateImageToolResult = { fileId: string };

export const generateImageActivity: ToolActivity<GenerateImageToolResult> = {
  createStep: (toolCall: ToolCall) => {
    const parsed = generateImageArgsSchema.safeParse(parseJsonRecord(toolCall.arguments));
    return {
      kind: 'tool',
      id: toolCall.id,
      tool: TOOL_NAMES.generateImage,
      detail: parsed.success ? parsed.data.prompt : undefined,
      detailPlacement: 'below',
    };
  },
  parsePersistedResult: (raw) => parseGenericPersistedToolResult<GenerateImageToolResult>(raw),
};

type BuildGenerateImageToolParams = {
  model: LlmModel;
  apiKeyId: string;
  userId: string;
  relatedFileEntities: FileModel[];
  generatedFileIds: string[];
};

export function buildGenerateImageTool({
  model,
  apiKeyId,
  userId,
  relatedFileEntities,
  generatedFileIds,
}: BuildGenerateImageToolParams): ToolRegistration<GenerateImageToolResult> {
  const definition: ToolDefinition = {
    name: TOOL_NAMES.generateImage,
    description:
      'Generates one image from a text prompt and stores it in this conversation. Call it at most once per answer: any further call in the same answer fails without creating an image. Set "aspectRatio" to "landscape" or "portrait" only when the user asks for that format, otherwise use "quadratic" (square). Pass the file IDs of up to 4 images of this conversation in "referenceFileIds" to edit or combine them, or an empty list if there are none. The result is {"fileId"} on success or {"error"} on failure; if it fails, tell the user that no image could be created.',
    parameters: toolParameters({
      prompt: {
        type: 'string',
        description: 'Precise description of the image to generate, in the language of the user.',
        minLength: 1,
      },
      aspectRatio: {
        description: 'The aspect ratio of the image, or null for the default "quadratic".',
        anyOf: [{ type: 'string', enum: ['quadratic', 'landscape', 'portrait'] }, { type: 'null' }],
      },
      referenceFileIds: {
        type: 'array',
        description: 'File IDs of up to 4 images of this conversation to use as input.',
        items: { type: 'string' },
        maxItems: MAX_REFERENCE_IMAGES,
      },
    }),
  };

  const conversationImageIds = new Set(
    relatedFileEntities.filter((file) => isImageFile(file.name)).map((file) => file.id),
  );
  let hasBeenCalled = false;

  const handler = async (
    args: Record<string, unknown>,
    options?: ToolHandlerOptions,
  ): ToolOutcome<GenerateImageToolResult> => {
    if (hasBeenCalled) {
      return { error: 'An image was already requested for this answer.' };
    }
    hasBeenCalled = true;
    if (options?.abortSignal?.aborted) {
      return { error: 'The image could not be generated.' };
    }

    const parsedArgs = generateImageArgsSchema.safeParse(args);
    if (!parsedArgs.success) {
      return { error: 'Invalid image request.' };
    }

    const { prompt, aspectRatio, referenceFileIds } = parsedArgs.data;
    const referenceIds = referenceFileIds ?? [];

    if (referenceIds.length > MAX_REFERENCE_IMAGES) {
      return { error: `At most ${MAX_REFERENCE_IMAGES} reference images are allowed.` };
    }
    if (referenceIds.some((fileId) => !conversationImageIds.has(fileId))) {
      return { error: 'A reference file is not an image of this conversation.' };
    }
    if (referenceIds.length > 0 && (model.supportedImageFormats?.length ?? 0) === 0) {
      return { error: 'The image model does not support reference images.' };
    }

    try {
      const inputImages = await loadInputImages({ model, inputFileIds: referenceIds, userId });
      const result = await generateImageWithBilling(model.id, prompt, apiKeyId, {
        size: getImageSize({ model, aspectRatio: aspectRatio ?? 'quadratic' }),
        inputImages,
      });

      const image = result.data[0];
      if (!image) {
        throw new Error('No image data received from API');
      }

      const fileId = `file_${cnanoid()}`;
      const imageBuffer = Buffer.from(image, 'base64');
      await persistGeneratedImage({
        fileId,
        imageBuffer,
        userId,
        metadata: { generatedImage: true },
      });

      options?.reportUsage?.({
        modelId: model.id,
        usage: { completionTokens: 0, promptTokens: 0, totalTokens: 0 },
        priceInCents: result.priceInCents,
        provider: result.provider,
        modelName: result.modelName,
      });
      generatedFileIds.push(fileId);

      return { fileId };
    } catch (error) {
      logError('Error generating image in chat', { error });
      return { error: 'The image could not be generated.' };
    }
  };

  return {
    definition,
    handler,
    activity: generateImageActivity,
  };
}
