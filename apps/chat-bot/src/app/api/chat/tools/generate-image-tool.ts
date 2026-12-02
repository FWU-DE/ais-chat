import { generateImageWithBilling, TokenPointsExceededError } from '@ais-chat/ai-core';
import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import type { ToolCall, ToolHandlerOptions, ToolOutcome } from '@ais-chat/ai-core/chat/types';
import type { LlmModel } from '@ais-chat/api-database';
import { dbInsertConversationUsage } from '@shared/db/functions/token-usage';
import type { ConversationSelectModel, FileModel } from '@shared/db/schema';
import {
  constructNewMessageEvent,
  constructTokenBudgetExceededEvent,
  sendRabbitmqEvent,
} from '@shared/rabbitmq';
import { userHasReachedTokenPointsLimit } from '@shared/users/usage';
import sharp from 'sharp';
import { z } from 'zod';

import { fetchInputImages } from '@/app/(authed)/(chat-bot)/image-generation/image-generation-input-files';
import type { UserAndContext } from '@/auth/types';
import { TOOL_NAMES } from '@/types/tool-names';
import { parseJsonRecord } from '@/utils/chat/tool-result-parsing';

import { parseGenericPersistedToolResult } from './parse-persisted-tool-result';
import type { ToolActivity, ToolDefinition, ToolRegistration } from './types';

const MAX_PROMPT_LENGTH = 4000;
const MAX_ALT_TEXT_LENGTH = 200;
const SLOT_LIST_LIMIT = 4;
export const GENERATED_IMAGE_PLACEHOLDER = '[[AIS_CHAT_IMAGE]]';

const argsSchema = z
  .object({
    prompt: z.string().trim().min(1).max(MAX_PROMPT_LENGTH),
    altText: z.string().trim().min(1).max(MAX_ALT_TEXT_LENGTH),
    referenceSlots: z.array(z.number().int().min(1)).max(SLOT_LIST_LIMIT).optional().default([]),
  })
  .superRefine(({ referenceSlots }, context) => {
    if (new Set(referenceSlots).size !== referenceSlots.length) {
      context.addIssue({
        code: 'custom',
        path: ['referenceSlots'],
        message: 'Reference slots must be unique.',
      });
    }
  });

export const generatedImageToolResultSchema = z.object({
  placeholder: z.literal(GENERATED_IMAGE_PLACEHOLDER),
  altText: z.string(),
  usedReferences: z.boolean(),
  omittedReferenceCount: z.number().int().nonnegative(),
});
type GeneratedImageToolResult = z.infer<typeof generatedImageToolResultSchema>;

export type GeneratedImageToolOptions = {
  user: UserAndContext;
  conversation: ConversationSelectModel;
  model: LlmModel;
  apiKeyId: string;
  safetyModelName?: string;
  references: readonly FileModel[];
  stageImage: (image: { data: Buffer; altText: string }) => Promise<{ fileId: string }>;
};

export const generateImageActivity: ToolActivity<GeneratedImageToolResult> = {
  createStep: (call: ToolCall) => {
    const parsed = argsSchema.safeParse(parseJsonRecord(call.arguments));
    return {
      kind: 'tool',
      id: call.id,
      tool: TOOL_NAMES.generateImage,
      detail: parsed.success ? parsed.data.prompt : undefined,
      detailPlacement: 'below',
    };
  },
  parsePersistedResult: (raw) => parseGenericToolResult(raw),
};

function parseGenericToolResult(
  raw: unknown,
): GeneratedImageToolResult | import('@ais-chat/ai-core/chat/types').ToolErrorResult | undefined {
  const parsed = generatedImageToolResultSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return parseGenericPersistedToolResult<GeneratedImageToolResult>(raw);
}

export function buildGenerateImageTool(
  options: GeneratedImageToolOptions,
): ToolRegistration<GeneratedImageToolResult> | undefined {
  if (
    options.user.userRole !== 'teacher' ||
    !options.user.federalState.featureToggles.isImageGenerationEnabled
  ) {
    return undefined;
  }
  const referenceDescriptions = [...options.references]
    .slice(-SLOT_LIST_LIMIT)
    .map((file, index) => {
      const safeName =
        file.name
          .split(/[\\/]/)
          .at(-1)
          ?.replace(/[\r\n]/g, '')
          .slice(0, 100) || 'uploaded image';
      return `${index + 1}: ${safeName}`;
    });
  const definition: ToolDefinition = {
    name: TOOL_NAMES.generateImage,
    description: `Generate one image from a user-approved prompt. Latest active chat image slots (numbered, no IDs): ${referenceDescriptions.join('; ') || 'none'}. You may refer only to these slots. The successful result includes a placeholder; place it exactly once in your final response where the image should appear. Never output a Markdown image, link, URL, or invented file ID for it. If the result says any references were omitted, do not claim they were used.`,
    parameters: toolParameters({
      prompt: {
        type: 'string',
        description: 'The user-approved visual intent, as a concise image prompt.',
        minLength: 1,
        maxLength: MAX_PROMPT_LENGTH,
      },
      altText: {
        type: 'string',
        description: 'Short accessible German alternative text describing the image.',
        minLength: 1,
        maxLength: MAX_ALT_TEXT_LENGTH,
      },
      referenceSlots: {
        type: 'array',
        description: 'Optional unique 1-based slots for recent active chat images.',
        items: { type: 'integer' },
        maxItems: SLOT_LIST_LIMIT,
      },
    }),
  };

  let requestLocked = false;
  const handler = async (
    args: Record<string, unknown>,
    handlerOptions?: ToolHandlerOptions,
  ): ToolOutcome<GeneratedImageToolResult> => {
    const parsed = argsSchema.safeParse(args);
    if (!parsed.success) {
      return {
        error:
          'Invalid image-generation request. Provide a prompt, short alt text, and valid unique reference slots.',
      };
    }
    if (requestLocked) {
      return { error: 'An image request has already been started for this answer.' };
    }
    const { prompt, altText, referenceSlots } = parsed.data;
    if (handlerOptions?.abortSignal?.aborted) {
      return { error: 'The image request was cancelled before generation started.' };
    }
    const references = [...options.references].slice(-SLOT_LIST_LIMIT);
    if (referenceSlots.some((slot) => slot > references.length)) {
      return { error: 'A selected reference image is unavailable.' };
    }
    const selected = referenceSlots.map((slot) => references[slot - 1]!);

    requestLocked = true;
    let providerStarted = false;
    try {
      const inputImages =
        selected.length > 0
          ? await fetchInputImages({
              inputFileIds: selected.map((file) => file.id),
              userId: options.user.id,
            })
          : [];
      const budgetExceeded = await userHasReachedTokenPointsLimit({ user: options.user });
      if (budgetExceeded) {
        await sendRabbitmqEvent(constructTokenBudgetExceededEvent({ user: options.user }));
        requestLocked = false;
        return { error: 'The image could not be generated because the usage budget is exhausted.' };
      }

      if (handlerOptions?.abortSignal?.aborted) {
        requestLocked = false;
        return { error: 'The image request was cancelled before generation started.' };
      }

      const supportedFormats = new Set(
        (options.model.supportedImageFormats ?? []).map(normalizeImageFormat).filter(Boolean),
      );
      const compatibleInputImages = inputImages.filter((image) =>
        supportedFormats.has(normalizeImageFormat(image.mimeType)),
      );
      const omittedReferenceCount = inputImages.length - compatibleInputImages.length;
      const useReferences = compatibleInputImages.length > 0;
      providerStarted = true;
      const result = await generateImageWithBilling(
        options.model.id,
        prompt,
        options.apiKeyId,
        useReferences
          ? {
              size: options.model.imageGenerationConfig?.aspectRatio?.quadratic ?? 'auto',
              inputImages: compatibleInputImages,
            }
          : { size: options.model.imageGenerationConfig?.aspectRatio?.quadratic ?? 'auto' },
        options.safetyModelName,
      );
      await dbInsertConversationUsage({
        conversationId: options.conversation.id,
        userId: options.user.id,
        modelId: options.model.id,
        completionTokens: 0,
        promptTokens: 0,
        costsInCent: result.priceInCents,
      });
      await sendRabbitmqEvent(
        constructNewMessageEvent({
          user: options.user,
          promptTokens: 0,
          completionTokens: 0,
          costsInCent: result.priceInCents,
          provider: result.provider,
          modelName: result.modelName,
          anonymous: false,
          conversation: options.conversation,
        }),
      );
      const first = result.data[0];
      if (!first) return { error: 'The image provider returned no image.' };
      const data = await sharp(Buffer.from(first, 'base64')).png().toBuffer();
      await options.stageImage({ data, altText });
      return {
        placeholder: GENERATED_IMAGE_PLACEHOLDER,
        altText,
        usedReferences: useReferences,
        omittedReferenceCount,
      };
    } catch (error) {
      if (!providerStarted) {
        requestLocked = false;
      }
      if (error instanceof TokenPointsExceededError) {
        return { error: 'The image could not be generated because the usage budget is exhausted.' };
      }
      return { error: 'The image could not be generated. Please try again later.' };
    }
  };
  return { definition, handler, activity: generateImageActivity };
}

function normalizeImageFormat(format: string): string {
  const normalized = format.trim().toLowerCase();
  const subtype = normalized.startsWith('image/') ? normalized.slice('image/'.length) : normalized;
  if (subtype === 'jpg' || subtype === 'jpe') {
    return 'image/jpeg';
  }
  if (subtype === 'jpeg') {
    return 'image/jpeg';
  }
  return subtype ? `image/${subtype}` : '';
}
