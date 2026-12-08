import type { InsertConversationMessageModel } from '@shared/db/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  deleteFileFromS3: vi.fn(),
  logError: vi.fn(),
  uploadFileToS3: vi.fn(),
}));

vi.mock('@shared/logging', () => ({ logError: mocks.logError }));
vi.mock('@shared/random/randomService', () => ({ cnanoid: () => 'image-id' }));
vi.mock('@shared/s3', () => ({
  deleteFileFromS3: mocks.deleteFileFromS3,
  uploadFileToS3: mocks.uploadFileToS3,
}));

import { TOOL_NAMES } from '@/types/tool-names';
import { getDocumentAttachmentReference } from '@/utils/files/document-images';

import {
  createGeneratedImageLifecycle,
  createGeneratedImageMarkdown,
} from './generated-image-lifecycle';

const imageData = Buffer.from('generated-image');
const fileId = 'file_generated_image-id';
const toolCallId = 'image-tool-call';
const assistantMessageId = 'final-assistant-message';
const altText = 'Red [boat]';
const imageReference = getDocumentAttachmentReference(fileId);
const markdown = createGeneratedImageMarkdown(altText, imageReference);

function toolResult(overrides: Record<string, unknown> = {}) {
  return {
    fileId,
    imageReference,
    markdown,
    altText,
    usedReferences: false,
    omittedReferenceCount: 0,
    ...overrides,
  };
}

function assistantMessage({
  id,
  content,
  toolCalls,
}: {
  id: string;
  content: string;
  toolCalls?: Array<{ id: string }>;
}) {
  return {
    id,
    role: 'assistant',
    content,
    toolCalls: toolCalls ?? null,
    parameters: null,
  } as unknown as InsertConversationMessageModel;
}

async function stageImage(lifecycle = createGeneratedImageLifecycle()) {
  await lifecycle.stageImage({ data: imageData, altText });
  return lifecycle;
}

describe('createGeneratedImageLifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.uploadFileToS3.mockResolvedValue(undefined);
    mocks.deleteFileFromS3.mockResolvedValue(undefined);
  });

  it('stages image data and only accepts a matching generated-image tool result', async () => {
    const lifecycle = createGeneratedImageLifecycle();

    await expect(lifecycle.stageImage({ data: imageData, altText })).resolves.toEqual({ fileId });
    expect(mocks.uploadFileToS3).toHaveBeenCalledWith({
      key: `message_attachments/${fileId}`,
      body: imageData,
      contentType: 'image/png',
    });

    expect(
      lifecycle.recordToolResult({ name: 'math_calculate', toolCallId, result: toolResult() }),
    ).toBe(false);
    expect(
      lifecycle.recordToolResult({
        name: TOOL_NAMES.generateImage,
        toolCallId,
        result: { ...toolResult(), fileId: 'file_generated_not-staged' } as never,
      }),
    ).toBe(false);
    expect(
      lifecycle.recordToolResult({
        name: TOOL_NAMES.generateImage,
        toolCallId,
        result: toolResult({ altText: 'Different alt text' }) as never,
      }),
    ).toBe(false);
    expect(
      lifecycle.recordToolResult({
        name: TOOL_NAMES.generateImage,
        toolCallId,
        result: toolResult({ imageReference: 'attachment://different-file' }) as never,
      }),
    ).toBe(false);
    expect(
      lifecycle.recordToolResult({
        name: TOOL_NAMES.generateImage,
        toolCallId,
        result: toolResult({ markdown: '![invented](attachment://different-file)' }) as never,
      }),
    ).toBe(false);
    expect(
      lifecycle.recordToolResult({
        name: TOOL_NAMES.generateImage,
        toolCallId,
        result: { fileId, altText } as never,
      }),
    ).toBe(false);

    expect(
      lifecycle.recordToolResult({
        name: TOOL_NAMES.generateImage,
        toolCallId,
        result: toolResult() as never,
      }),
    ).toBe(true);
    expect(lifecycle.hasMeaningfulToolOutput({ name: TOOL_NAMES.generateImage, toolCallId })).toBe(
      true,
    );
    expect(
      lifecycle.hasMeaningfulToolOutput({ name: TOOL_NAMES.generateImage, toolCallId: 'other' }),
    ).toBe(false);
    expect(lifecycle.hasMeaningfulToolOutput({ name: 'math_calculate', toolCallId })).toBe(false);

    await lifecycle.stageImage({ data: imageData, altText });
    expect(
      lifecycle.recordToolResult({
        name: TOOL_NAMES.generateImage,
        toolCallId: 'second-call',
        result: toolResult() as never,
      }),
    ).toBe(false);
  });

  it('replaces the first streamed image reference and stores metadata on the final message', async () => {
    const lifecycle = await stageImage();
    lifecycle.recordToolResult({
      name: TOOL_NAMES.generateImage,
      toolCallId,
      result: toolResult() as never,
    });
    const callMessage = assistantMessage({
      id: 'tool-call-message',
      content: 'I will create the image.',
      toolCalls: [{ id: toolCallId }],
    });
    const finalMessage = assistantMessage({
      id: assistantMessageId,
      content: `Here it is: ${markdown} Duplicate: ${markdown}`,
    });
    const messages = [callMessage, finalMessage];

    const result = lifecycle.prepareMessagesAndStreamPayload({
      messagesToInsert: messages,
      assistantMessageId,
    });

    expect(finalMessage.content).toBe(`Here it is: ${markdown} Duplicate: `);
    expect(finalMessage.parameters).toEqual({ generatedImage: { fileId, altText } });
    expect(result).toEqual({
      streamPayload: {
        fileId,
        content: `I will create the image.\n\nHere it is: ${markdown} Duplicate: `,
      },
      file: {
        fileId,
        name: expect.stringMatching(/^generated_image_\d+\.png$/),
        size: imageData.length,
        type: 'image/png',
        conversationMessageId: assistantMessageId,
      },
    });
  });

  it('places the image at the tool call boundary when the final answer omits its reference', async () => {
    const lifecycle = await stageImage();
    lifecycle.recordToolResult({
      name: TOOL_NAMES.generateImage,
      toolCallId,
      result: toolResult() as never,
    });
    const callMessage = assistantMessage({
      id: 'tool-call-message',
      content: 'I will create the image.',
      toolCalls: [{ id: toolCallId }],
    });
    const finalMessage = assistantMessage({ id: assistantMessageId, content: 'Done.' });

    const result = lifecycle.prepareMessagesAndStreamPayload({
      messagesToInsert: [callMessage, finalMessage],
      assistantMessageId,
    });

    expect(callMessage.content).toBe(`I will create the image.\n\n${markdown}`);
    expect(result?.streamPayload.content).toBe(`I will create the image.\n\n${markdown}\n\nDone.`);
  });

  it('uses the last assistant message as the image placement fallback', async () => {
    const lifecycle = await stageImage();
    lifecycle.recordToolResult({
      name: TOOL_NAMES.generateImage,
      toolCallId,
      result: toolResult() as never,
    });
    const finalMessage = assistantMessage({ id: assistantMessageId, content: 'Done.' });

    const result = lifecycle.prepareMessagesAndStreamPayload({
      messagesToInsert: [finalMessage],
      assistantMessageId,
    });

    expect(finalMessage.content).toBe(`Done.\n\n${markdown}`);
    expect(result?.streamPayload.content).toBe(finalMessage.content);
  });

  it('requires an assistant message for the generated-image result', async () => {
    const lifecycle = await stageImage();
    lifecycle.recordToolResult({
      name: TOOL_NAMES.generateImage,
      toolCallId,
      result: toolResult() as never,
    });

    expect(() =>
      lifecycle.prepareMessagesAndStreamPayload({
        messagesToInsert: [],
        assistantMessageId,
      }),
    ).toThrow('Generated image assistant message is missing');
  });

  it('deletes unpersisted staged images and logs cleanup failures', async () => {
    mocks.deleteFileFromS3.mockRejectedValueOnce(new Error('S3 unavailable'));
    const lifecycle = await stageImage();

    await lifecycle.cleanupUnpersisted();

    expect(mocks.deleteFileFromS3).toHaveBeenCalledWith({
      key: `message_attachments/${fileId}`,
    });
    expect(mocks.logError).toHaveBeenCalledWith(
      'Error cleaning up staged generated image:',
      expect.any(Error),
    );
  });

  it('reports an accepted image only after a matching tool result was recorded', async () => {
    const lifecycle = await stageImage();
    expect(lifecycle.hasAcceptedImage()).toBe(false);

    lifecycle.recordToolResult({
      name: TOOL_NAMES.generateImage,
      toolCallId,
      result: toolResult() as never,
    });

    expect(lifecycle.hasAcceptedImage()).toBe(true);
  });

  it('does not report an accepted image when the tool result does not match the staged image', async () => {
    const lifecycle = await stageImage();

    lifecycle.recordToolResult({
      name: TOOL_NAMES.generateImage,
      toolCallId,
      result: toolResult({ altText: 'Different alt text' }) as never,
    });

    expect(lifecycle.hasAcceptedImage()).toBe(false);
  });

  it('keeps staged images after persistence succeeds', async () => {
    const lifecycle = await stageImage();
    lifecycle.markPersisted();

    await lifecycle.cleanupUnpersisted();

    expect(mocks.deleteFileFromS3).not.toHaveBeenCalled();
  });
});
