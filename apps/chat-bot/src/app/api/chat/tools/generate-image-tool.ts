import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import type { ToolCall, ToolHandlerOptions, ToolOutcome } from '@ais-chat/ai-core/chat/types';
import { linkFileToSharedChatConversation } from '@shared/db/functions/files';
import {
  releaseImageGeneration,
  reserveImageGeneration,
} from '@shared/db/functions/image-generation-quota';
import type { FileModel } from '@shared/db/schema';
import { InvalidArgumentError } from '@shared/error';
import { logError } from '@shared/logging';
import { imageAspectRatioPresetSchema } from '@shared/utils/chat';
import { z } from 'zod';

import { IMAGE_GENERATION_INPUT_LIMIT } from '@/configuration-text-inputs/const';
import { TOOL_NAMES } from '@/types/tool-names';
import { parseJsonRecord } from '@/utils/chat/tool-result-parsing';
import { isImageFile } from '@/utils/files/generic';
import {
  generateAndStoreImage,
  prepareImageGenerationOptions,
} from '@/utils/images/generated-image-service';

import type { ChatImageGeneration } from '../image-generation';
import { parseGenericPersistedToolResult } from './parse-persisted-tool-result';
import type { ToolActivity, ToolDefinition, ToolRegistration } from './types';

const generateImageArgsSchema = z.object({
  prompt: z.string().trim().min(1),
  aspectRatio: imageAspectRatioPresetSchema.nullish(),
  referenceFileIds: z.array(z.string()).nullish(),
});

type GenerateImageToolResult = { fileId: string };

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
  applyResult: (step, result) => ({
    ...step,
    generatedImageId: typeof result.fileId === 'string' ? result.fileId : undefined,
  }),
  parsePersistedResult: (raw) => parseGenericPersistedToolResult<GenerateImageToolResult>(raw),
};

type BuildGenerateImageToolParams = ChatImageGeneration & {
  apiKeyId: string;
  userId: string;
  relatedFileEntities: Pick<FileModel, 'id' | 'name'>[];
};

export function buildGenerateImageTool({
  model,
  quota,
  apiKeyId,
  userId,
  relatedFileEntities,
}: BuildGenerateImageToolParams): ToolRegistration<GenerateImageToolResult> {
  const conversationImageIds = new Set(
    relatedFileEntities.filter((file) => isImageFile(file.name)).map((file) => file.id),
  );
  const definition: ToolDefinition = {
    name: TOOL_NAMES.generateImage,
    description:
      'Generate one image for this answer. Call at most once, even on failure. Edit or combine images by passing their file IDs from this conversation. Returns the generated file ID.',
    parameters: toolParameters({
      prompt: {
        type: 'string',
        description: 'Precise description of the image to generate, in the language of the user.',
        minLength: 1,
      },
      aspectRatio: {
        description: 'Use the requested format, or null for the square default.',
        anyOf: [{ type: 'string', enum: imageAspectRatioPresetSchema.options }, { type: 'null' }],
      },
      referenceFileIds: {
        type: 'array',
        description:
          'Use image file IDs from this conversation. For attachment:// references, pass only the ID. Pass an empty list without references.',
        items: { type: 'string' },
        maxItems: IMAGE_GENERATION_INPUT_LIMIT,
      },
    }),
  };

  const handler = async (
    args: Record<string, unknown>,
    options?: ToolHandlerOptions,
  ): ToolOutcome<GenerateImageToolResult> => {
    if (options?.abortSignal?.aborted) {
      return { error: 'The image could not be generated.' };
    }

    const parsedArgs = generateImageArgsSchema.safeParse(args);
    if (!parsedArgs.success) {
      return { error: 'Invalid image request.' };
    }

    const { prompt, aspectRatio, referenceFileIds } = parsedArgs.data;
    const referenceIds = referenceFileIds ?? [];

    if (referenceIds.some((fileId) => !conversationImageIds.has(fileId))) {
      return { error: 'A reference file is not an image of this conversation.' };
    }

    let reserved = false;
    let billed = false;
    try {
      const owner = quota?.shared
        ? { userId: null, sharedSessionId: quota.conversationId }
        : { userId };
      const imageOptions = await prepareImageGenerationOptions({
        model,
        aspectRatio: aspectRatio ?? 'quadratic',
        inputFileIds: referenceIds,
        ...owner,
      });
      if (quota) {
        reserved = await reserveImageGeneration(quota);
        if (!reserved) return { error: 'The image allowance for this conversation is exhausted.' };
      }

      const { fileId } = await generateAndStoreImage({
        modelId: model.id,
        prompt,
        apiKeyId,
        options: { ...imageOptions, signal: options?.abortSignal },
        reportUsage: (usage) => {
          billed = true;
          return options?.reportUsage?.(usage);
        },
        userId: owner.userId,
        metadata: { generatedImage: true },
      });
      // The client may request the image before the final assistant message is saved.
      if (quota?.shared) {
        await linkFileToSharedChatConversation({ fileId, conversationId: quota.conversationId });
      }
      return { fileId };
    } catch (error) {
      if (error instanceof InvalidArgumentError) return { error: error.message };
      logError('Error generating image in chat', error);
      return { error: 'The image could not be generated.' };
    } finally {
      // A billed image counts even if storage or response persistence fails.
      if (quota && reserved && !billed) {
        try {
          await releaseImageGeneration(quota);
        } catch (error) {
          logError('Failed to release image generation slot', error);
        }
      }
    }
  };

  return {
    definition,
    handler,
    activity: generateImageActivity,
    oncePerRun: true,
  };
}
