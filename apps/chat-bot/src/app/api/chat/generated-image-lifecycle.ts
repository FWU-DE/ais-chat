import type { ToolErrorResult, ToolResult } from '@ais-chat/ai-core/chat/types';
import { joinAgentLoopTexts } from '@shared/conversation/merge-tool-call-text';
import type { ConversationGeneratedImage } from '@shared/db/schema';
import type { InsertConversationMessageModel } from '@shared/db/types';
import { logError } from '@shared/logging';
import { cnanoid } from '@shared/random/randomService';
import { deleteFileFromS3, uploadFileToS3 } from '@shared/s3';
import { z } from 'zod';

import { TOOL_NAMES } from '@/types/tool-names';
import { getDocumentAttachmentReference } from '@/utils/files/document-images';

export const generatedImageToolResultSchema = z.object({
  fileId: z.string().min(1),
  imageReference: z.string().min(1),
  markdown: z.string().min(1),
  altText: z.string(),
  usedReferences: z.boolean(),
  omittedReferenceCount: z.number().int().nonnegative(),
});

function escapeMarkdownImageAlt(altText: string): string {
  return altText
    .replaceAll('\\', '\\\\')
    .replaceAll('[', '\\[')
    .replaceAll(']', '\\]')
    .replaceAll('\n', ' ')
    .replaceAll('\r', ' ');
}

export function createGeneratedImageMarkdown(altText: string, imageReference: string): string {
  return `![${escapeMarkdownImageAlt(altText)}](${imageReference})`;
}

type StagedImage = {
  fileId: string;
  data: Buffer;
  altText: string;
};

type AcceptedImage = ConversationGeneratedImage & {
  toolCallId: string;
  imageReference: string;
  markdown: string;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findImageReferencePattern(imageReference: string): RegExp {
  return new RegExp(
    `!\\[((?:\\\\.|[^\\]])*)\\]\\(${escapeRegExp(imageReference)}(?:\\s+"[^"]*")?\\)`,
    'g',
  );
}

export function createGeneratedImageLifecycle() {
  const stagedImages = new Map<string, StagedImage>();
  let acceptedImage: AcceptedImage | undefined;
  let persisted = false;

  async function stageImage({
    data,
    altText,
  }: {
    data: Buffer;
    altText: string;
  }): Promise<{ fileId: string }> {
    const fileId = `file_generated_${cnanoid()}`;
    await uploadFileToS3({
      key: `message_attachments/${fileId}`,
      body: data,
      contentType: 'image/png',
    });
    stagedImages.set(fileId, { fileId, data, altText });
    return { fileId };
  }

  function recordToolResult({
    name,
    toolCallId,
    result,
  }: {
    name: string;
    toolCallId: string;
    result: ToolResult | ToolErrorResult;
  }): boolean {
    if (name !== TOOL_NAMES.generateImage || acceptedImage !== undefined) {
      return false;
    }

    const parsed = generatedImageToolResultSchema.safeParse(result);
    if (!parsed.success) {
      return false;
    }
    const { fileId, imageReference, markdown, altText } = parsed.data;
    const stagedImage = stagedImages.get(fileId);
    const expectedReference = getDocumentAttachmentReference(fileId);
    if (
      stagedImage === undefined ||
      stagedImage.altText !== altText ||
      imageReference !== expectedReference ||
      markdown !== createGeneratedImageMarkdown(altText, expectedReference)
    ) {
      return false;
    }

    acceptedImage = { fileId, altText, toolCallId, imageReference, markdown };
    return true;
  }

  function hasMeaningfulToolOutput({
    name,
    toolCallId,
  }: {
    name: string;
    toolCallId: string;
  }): boolean {
    return name === TOOL_NAMES.generateImage && acceptedImage?.toolCallId === toolCallId;
  }

  // Rewrites message rows in place before they are inserted as one persisted turn.
  function prepareMessagesAndStreamPayload({
    messagesToInsert,
    assistantMessageId,
  }: {
    messagesToInsert: InsertConversationMessageModel[];
    assistantMessageId: string;
  }) {
    if (acceptedImage === undefined) {
      return undefined;
    }

    const { fileId, altText, toolCallId, imageReference, markdown } = acceptedImage;
    const stagedImage = stagedImages.get(fileId);
    if (stagedImage === undefined) {
      throw new Error('Generated image bytes were not staged');
    }

    const referencePattern = findImageReferencePattern(imageReference);
    let insertedReference = false;
    for (const message of messagesToInsert) {
      if (message.role !== 'assistant') {
        continue;
      }
      message.content = message.content.replace(referencePattern, () => {
        if (insertedReference) {
          return '';
        }
        insertedReference = true;
        return markdown;
      });
    }

    if (!insertedReference) {
      const callMessage = messagesToInsert.find((message) =>
        message.toolCalls?.some((call) => call.id === toolCallId),
      );
      const fallbackMessage = callMessage ?? messagesToInsert.at(-1);
      if (fallbackMessage === undefined) {
        throw new Error('Generated image assistant message is missing');
      }
      fallbackMessage.content = joinAgentLoopTexts([fallbackMessage.content, markdown]);
    }

    const finalMessage = messagesToInsert.find((message) => message.id === assistantMessageId);
    if (finalMessage === undefined || finalMessage.role !== 'assistant') {
      throw new Error('Generated image assistant message is missing');
    }
    const persistedImage: ConversationGeneratedImage = { fileId, altText };
    finalMessage.parameters = {
      ...finalMessage.parameters,
      generatedImage: persistedImage,
    };

    const mergedDisplayText = joinAgentLoopTexts(
      messagesToInsert
        .filter(
          (message) =>
            message.role === 'assistant' &&
            (message.id === assistantMessageId || (message.toolCalls?.length ?? 0) > 0),
        )
        .map((message) => message.content),
    );

    return {
      streamPayload: { fileId, content: mergedDisplayText },
      file: {
        fileId,
        name: `generated_image_${Date.now()}.png`,
        size: stagedImage.data.length,
        type: 'image/png',
        conversationMessageId: assistantMessageId,
      },
    };
  }

  async function cleanupUnpersisted() {
    if (persisted) {
      return;
    }

    const results = await Promise.allSettled(
      [...stagedImages.keys()].map((fileId) =>
        deleteFileFromS3({ key: `message_attachments/${fileId}` }),
      ),
    );
    for (const result of results) {
      if (result.status === 'rejected') {
        logError('Error cleaning up staged generated image:', result.reason);
      }
    }
    stagedImages.clear();
  }

  return {
    stageImage,
    recordToolResult,
    hasMeaningfulToolOutput,
    prepareMessagesAndStreamPayload,
    cleanupUnpersisted,
    markPersisted() {
      persisted = true;
    },
  };
}
