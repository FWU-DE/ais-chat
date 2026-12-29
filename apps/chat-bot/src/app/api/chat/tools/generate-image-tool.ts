import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import type { ToolCall, ToolHandlerOptions, ToolOutcome } from '@ais-chat/ai-core/chat/types';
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
  type ImageGenerationModel,
  prepareImageGenerationOptions,
} from '@/utils/images/generated-image-service';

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

type BuildGenerateImageToolParams = {
  model: ImageGenerationModel;
  apiKeyId: string;
  userId: string;
  relatedFileEntities: Pick<FileModel, 'id' | 'name'>[];
  /** Set in a shared chat: its images belong to the session, not to a user. */
  sharedSession?: { sharedSessionId: string };
};

export function buildGenerateImageTool({
  model,
  apiKeyId,
  userId,
  relatedFileEntities,
  sharedSession,
}: BuildGenerateImageToolParams): ToolRegistration<GenerateImageToolResult> {
  const conversationImageIds = new Set(
    relatedFileEntities.filter((file) => isImageFile(file.name)).map((file) => file.id),
  );
  const hasSquareSize = Boolean(model.imageGenerationConfig?.aspectRatio?.quadratic);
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
        description: `Use landscape or portrait only if the user explicitly asks for that format. Otherwise pass null${hasSquareSize ? ': images are square (quadratic) by default' : ''}.`,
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

    try {
      const imageOptions = await prepareImageGenerationOptions({
        model,
        aspectRatio: aspectRatio ?? 'quadratic',
        inputFileIds: referenceIds,
        ...(sharedSession ? { sharedSessionId: sharedSession.sharedSessionId } : { userId }),
      });
      const { fileId } = await generateAndStoreImage({
        modelId: model.id,
        prompt,
        apiKeyId,
        options: { ...imageOptions, signal: options?.abortSignal },
        reportUsage: (usage) => options?.reportUsage?.(usage),
        userId: sharedSession ? null : userId,
        metadata: { generatedImage: true },
      });
      return { fileId };
    } catch (error) {
      if (error instanceof InvalidArgumentError) return { error: error.message };
      logError('Error generating image in chat', error);
      return { error: 'The image could not be generated.' };
    }
  };

  return {
    definition,
    handler,
    activity: generateImageActivity,
    oncePerRun: true,
  };
}
