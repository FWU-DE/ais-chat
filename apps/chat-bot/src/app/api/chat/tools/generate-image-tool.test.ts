import { TokenPointsExceededError } from '@ais-chat/ai-core';
import type { LlmModel } from '@ais-chat/api-database';
import type { ConversationSelectModel, FileModel } from '@shared/db/schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  convertImage: vi.fn(),
  fetchInputImages: vi.fn(),
  generateBilledImage: vi.fn(),
  logError: vi.fn(),
  sharp: vi.fn(),
  stageImage: vi.fn(),
}));

vi.mock('sharp', () => ({ default: mocks.sharp }));
vi.mock('@shared/logging', () => ({ logError: mocks.logError }));
vi.mock('@/app/(authed)/(chat-bot)/image-generation/image-generation-input-files', () => ({
  fetchInputImages: mocks.fetchInputImages,
}));
vi.mock('@/app/api/utils/image-generation-usage', () => ({
  generateBilledImage: mocks.generateBilledImage,
}));

import { TOOL_NAMES } from '@/types/tool-names';
import { getDocumentAttachmentReference } from '@/utils/files/document-images';

import { buildGenerateImageTool, generateImageActivity } from './generate-image-tool';

const imageModel = {
  id: 'image-model',
  name: 'image-model-name',
  provider: 'bifrost',
  imageGenerationConfig: { aspectRatio: { quadratic: '1024x1024' } },
  supportedImageFormats: ['png'],
} as LlmModel;

const user = {
  id: 'teacher-id',
  userRole: 'teacher',
  federalState: {
    id: 'state-id',
    featureToggles: { isImageGenerationEnabled: true },
  },
} as Parameters<typeof buildGenerateImageTool>[0]['user'];

const conversation = { id: 'conversation-id' } as ConversationSelectModel;
const promptArgs = { prompt: '  a red boat  ', altText: '  A red boat  ' };
const generatedImageBase64 = Buffer.from('provider image').toString('base64');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchInputImages.mockResolvedValue([]);
  mocks.convertImage.mockResolvedValue(Buffer.from('normalized png'));
  mocks.sharp.mockReturnValue({ png: () => ({ toBuffer: mocks.convertImage }) });
  mocks.generateBilledImage.mockImplementation(async ({ onGenerationAttempt }) => {
    onGenerationAttempt?.();
    return generationResult();
  });
  mocks.stageImage.mockResolvedValue({ fileId: 'file_generated_result' });
});

function createImageTool(references: FileModel[] = []) {
  const tool = buildGenerateImageTool({
    user,
    conversation,
    model: imageModel,
    apiKeyId: 'api-key-id',
    safetyModelName: 'safety-model',
    references,
    stageImage: mocks.stageImage,
  });
  if (tool === undefined) {
    throw new Error('Expected image-generation tool to be enabled');
  }
  return tool;
}

function imageFile(id: string, name: string): FileModel {
  return { id, name } as FileModel;
}

function generationResult(data: string[] = [generatedImageBase64]) {
  return {
    data,
    priceInCents: 1,
    provider: 'azure',
    modelName: 'served-image-model',
  };
}

describe('buildGenerateImageTool', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchInputImages.mockResolvedValue([]);
    mocks.convertImage.mockResolvedValue(Buffer.from('normalized png'));
    mocks.sharp.mockReturnValue({ png: () => ({ toBuffer: mocks.convertImage }) });
    mocks.generateBilledImage.mockImplementation(async ({ onGenerationAttempt }) => {
      onGenerationAttempt?.();
      return generationResult();
    });
    mocks.stageImage.mockResolvedValue({ fileId: 'file_generated_result' });
  });

  it('is available only to teachers with the image-generation feature enabled', () => {
    expect(
      buildGenerateImageTool({
        user: { ...user, userRole: 'student' } as typeof user,
        conversation,
        model: imageModel,
        apiKeyId: 'api-key-id',
        references: [],
        stageImage: mocks.stageImage,
      }),
    ).toBeUndefined();
    expect(
      buildGenerateImageTool({
        user: {
          ...user,
          federalState: {
            ...user.federalState,
            featureToggles: { isImageGenerationEnabled: false },
          },
        } as typeof user,
        conversation,
        model: imageModel,
        apiKeyId: 'api-key-id',
        references: [],
        stageImage: mocks.stageImage,
      }),
    ).toBeUndefined();
  });

  it('describes only the four latest reference slots without exposing file IDs', () => {
    const references = [
      imageFile('oldest-id', 'old.png'),
      imageFile('first-id', 'folder/first.png'),
      imageFile('second-id', 'second.png'),
      imageFile('third-id', 'third.png'),
      imageFile('latest-id', 'latest.png'),
    ];

    const tool = createImageTool(references);

    expect(tool.definition.description).toContain('1: first.png');
    expect(tool.definition.description).toContain('4: latest.png');
    expect(tool.definition.description).not.toContain('old.png');
    expect(tool.definition.description).not.toContain('latest-id');
    expect(tool.definition.parameters.properties).toHaveProperty('referenceSlots');
  });

  it('rejects invalid arguments, aborted requests, duplicate slots, and unavailable slots', async () => {
    const tool = createImageTool([imageFile('reference-id', 'reference.png')]);

    await expect(tool.handler({ prompt: '', altText: '' })).resolves.toMatchObject({
      error: expect.any(String),
    });

    const alreadyAborted = new AbortController();
    alreadyAborted.abort();
    await expect(tool.handler(promptArgs, { abortSignal: alreadyAborted.signal })).resolves.toEqual(
      {
        error: 'The image request was cancelled before generation started.',
      },
    );
    await expect(tool.handler({ ...promptArgs, referenceSlots: [1, 1] })).resolves.toEqual({
      error: 'Reference slots must be unique.',
    });
    await expect(tool.handler({ ...promptArgs, referenceSlots: [2] })).resolves.toEqual({
      error: 'A selected reference image is unavailable.',
    });

    expect(mocks.generateBilledImage).not.toHaveBeenCalled();
  });

  it('generates and stages a new image when no references are selected', async () => {
    const tool = createImageTool();

    await expect(tool.handler(promptArgs)).resolves.toEqual({
      fileId: 'file_generated_result',
      imageReference: getDocumentAttachmentReference('file_generated_result'),
      markdown: '![A red boat](attachment://file_generated_result)',
      altText: 'A red boat',
      usedReferences: false,
      omittedReferenceCount: 0,
    });
    expect(mocks.fetchInputImages).not.toHaveBeenCalled();
    expect(mocks.generateBilledImage).toHaveBeenCalledWith(
      expect.objectContaining({
        usageConversationId: conversation.id,
        eventConversation: conversation,
        model: imageModel,
        prompt: 'a red boat',
        apiKeyId: 'api-key-id',
        safetyModelName: 'safety-model',
        options: { size: '1024x1024', abortSignal: undefined },
        onGenerationAttempt: expect.any(Function),
      }),
    );
    expect(mocks.sharp).toHaveBeenCalledWith(Buffer.from(generatedImageBase64, 'base64'));
    expect(mocks.stageImage).toHaveBeenCalledWith({
      data: Buffer.from('normalized png'),
      altText: 'A red boat',
    });
  });

  it('uses only compatible selected reference images and reports omitted references', async () => {
    const reference = imageFile('reference-id', 'reference.png');
    const inputImage = { mimeType: 'image/jpeg', data: Buffer.from('reference') };
    mocks.fetchInputImages.mockResolvedValue([inputImage]);
    const tool = createImageTool([reference]);

    const result = await tool.handler({ ...promptArgs, referenceSlots: [1] });

    expect(mocks.fetchInputImages).toHaveBeenCalledWith({
      inputFileIds: ['reference-id'],
      userId: user.id,
    });
    expect(mocks.generateBilledImage).toHaveBeenCalledWith(
      expect.objectContaining({
        options: { size: '1024x1024', abortSignal: undefined },
      }),
    );
    expect(result).toMatchObject({ usedReferences: false, omittedReferenceCount: 1 });
  });

  it('passes supported reference images to the generator', async () => {
    const inputImage = { mimeType: 'image/png', data: Buffer.from('reference') };
    mocks.fetchInputImages.mockResolvedValue([inputImage]);
    const tool = createImageTool([imageFile('reference-id', 'reference.png')]);

    const result = await tool.handler({ ...promptArgs, referenceSlots: [1] });

    expect(mocks.generateBilledImage).toHaveBeenCalledWith(
      expect.objectContaining({
        options: { size: '1024x1024', inputImages: [inputImage], abortSignal: undefined },
      }),
    );
    expect(result).toMatchObject({ usedReferences: true, omittedReferenceCount: 0 });
  });

  it('logs unexpected provider failures with the model but not budget exhaustion', async () => {
    const tool = createImageTool();

    mocks.generateBilledImage.mockRejectedValueOnce(new Error('provider 500'));
    await expect(tool.handler(promptArgs)).resolves.toEqual({
      error: 'The image could not be generated. Please try again later.',
    });
    expect(mocks.logError).toHaveBeenCalledWith(
      'Image generation failed unexpectedly.',
      expect.any(Error),
      expect.objectContaining({ modelId: imageModel.id }),
    );

    mocks.logError.mockClear();
    mocks.generateBilledImage.mockRejectedValueOnce(new TokenPointsExceededError());
    await tool.handler(promptArgs);
    expect(mocks.logError).not.toHaveBeenCalled();
  });

  it('allows a retry when the budget check fails before generation starts', async () => {
    mocks.generateBilledImage.mockRejectedValueOnce(new TokenPointsExceededError());
    const tool = createImageTool();

    await expect(tool.handler(promptArgs)).resolves.toEqual({
      error: 'The image could not be generated because the usage budget is exhausted.',
    });
    await expect(tool.handler(promptArgs)).resolves.toMatchObject({
      fileId: 'file_generated_result',
    });

    expect(mocks.generateBilledImage).toHaveBeenCalledTimes(2);
    expect(mocks.stageImage).toHaveBeenCalledOnce();
  });

  it('keeps the request locked after generation begins when the provider returns no image', async () => {
    mocks.generateBilledImage.mockImplementationOnce(async ({ onGenerationAttempt }) => {
      onGenerationAttempt?.();
      return generationResult([]);
    });
    const tool = createImageTool();

    await expect(tool.handler(promptArgs)).resolves.toEqual({
      error: 'The image provider returned no image.',
    });
    await expect(tool.handler(promptArgs)).resolves.toEqual({
      error: 'An image request has already been started for this answer.',
    });
    expect(mocks.stageImage).not.toHaveBeenCalled();
  });

  it('returns a cancelled result if abort is signalled during generation', async () => {
    const controller = new AbortController();
    mocks.generateBilledImage.mockImplementationOnce(async ({ onGenerationAttempt }) => {
      onGenerationAttempt?.();
      controller.abort();
      return generationResult();
    });
    const tool = createImageTool();

    await expect(tool.handler(promptArgs, { abortSignal: controller.signal })).resolves.toEqual({
      error: 'The image request was cancelled.',
    });
    expect(mocks.stageImage).not.toHaveBeenCalled();
  });

  it('resets the request lock when reference loading is cancelled before generation', async () => {
    const controller = new AbortController();
    mocks.fetchInputImages.mockImplementationOnce(async () => {
      controller.abort();
      return [];
    });
    const tool = createImageTool([imageFile('reference-id', 'reference.png')]);

    await expect(
      tool.handler({ ...promptArgs, referenceSlots: [1] }, { abortSignal: controller.signal }),
    ).resolves.toEqual({ error: 'The image request was cancelled before generation started.' });
    await expect(tool.handler(promptArgs)).resolves.toMatchObject({
      fileId: 'file_generated_result',
    });
    expect(mocks.generateBilledImage).toHaveBeenCalledOnce();
  });
});

describe('generateImageActivity', () => {
  it('parses arguments for activity detail and leaves invalid detail empty', () => {
    expect(
      generateImageActivity.createStep({
        id: 'call-1',
        name: TOOL_NAMES.generateImage,
        arguments: JSON.stringify({ prompt: 'A red boat', altText: 'Boat' }),
      }),
    ).toMatchObject({
      kind: 'tool',
      id: 'call-1',
      tool: TOOL_NAMES.generateImage,
      detail: 'A red boat',
    });

    expect(
      generateImageActivity.createStep({
        id: 'call-2',
        name: TOOL_NAMES.generateImage,
        arguments: '{bad json',
      }).detail,
    ).toBeUndefined();
  });

  it('parses generated-image and generic persisted tool results', () => {
    const generatedImageResult = {
      fileId: 'file_generated_test',
      imageReference: 'attachment://file_generated_test',
      markdown: '![Test](attachment://file_generated_test)',
      altText: 'Test',
      usedReferences: false,
      omittedReferenceCount: 0,
    };

    expect(generateImageActivity.parsePersistedResult(generatedImageResult)).toEqual(
      generatedImageResult,
    );
    expect(generateImageActivity.parsePersistedResult({ error: 'Provider failed' })).toEqual({
      error: 'Provider failed',
    });
    expect(generateImageActivity.parsePersistedResult(null)).toBeUndefined();
  });
});
