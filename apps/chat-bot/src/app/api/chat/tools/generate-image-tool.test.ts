import type { LlmModel } from '@ais-chat/api-database';
import type { FileModel } from '@shared/db/schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  generateImageWithBillingMock: vi.fn(),
  loadInputImagesMock: vi.fn(),
  uploadGeneratedImageMock: vi.fn(),
  insertGeneratedImageFileMock: vi.fn(),
  logErrorMock: vi.fn(),
}));

vi.mock('@ais-chat/ai-core', () => ({
  generateImageWithBilling: mocks.generateImageWithBillingMock,
}));

vi.mock('@/app/(authed)/(chat-bot)/image-generation/generated-image-service', () => ({
  getImageSize: ({ aspectRatio }: { aspectRatio: string }) =>
    ({ quadratic: '1024x1024', landscape: '1536x1024', portrait: '1024x1536' })[aspectRatio] ??
    'auto',
  loadInputImages: mocks.loadInputImagesMock,
  uploadGeneratedImage: mocks.uploadGeneratedImageMock,
  insertGeneratedImageFile: mocks.insertGeneratedImageFileMock,
}));

vi.mock('@shared/logging', () => ({
  logError: mocks.logErrorMock,
}));

import { buildGenerateImageTool, generateImageActivity } from './generate-image-tool';

const model: LlmModel = {
  id: 'image-model-1',
  provider: 'test',
  name: 'test-image',
  displayName: 'Test Image',
  description: 'Image model',
  priceMetadata: { type: 'image' },
  createdAt: new Date(),
  supportedImageFormats: ['png'],
  imageGenerationConfig: null,
  modelConfig: null,
  isNew: false,
  isDeleted: false,
  vendor: null,
  reasoning: null,
} as unknown as LlmModel;

const imageFile = (id: string): FileModel =>
  ({ id, name: `${id}.png`, type: 'image/png' }) as unknown as FileModel;

const successResult = {
  data: ['aGVsbG8='],
  priceInCents: 7,
  provider: 'test-provider',
  modelName: 'test-image',
};

function createTool({
  relatedFileEntities = [],
  supportedModel = model,
}: {
  relatedFileEntities?: FileModel[];
  supportedModel?: LlmModel;
} = {}) {
  const generatedFileIds: string[] = [];
  const tool = buildGenerateImageTool({
    model: supportedModel,
    apiKeyId: 'api-key-1',
    userId: 'user-1',
    relatedFileEntities,
    generatedFileIds,
  });
  return { tool, generatedFileIds };
}

describe('generate image tool', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.generateImageWithBillingMock.mockResolvedValue(successResult);
    mocks.loadInputImagesMock.mockResolvedValue([]);
    mocks.uploadGeneratedImageMock.mockResolvedValue(undefined);
    mocks.insertGeneratedImageFileMock.mockResolvedValue(undefined);
  });

  it('generates one image, stores it and returns its file ID', async () => {
    const { tool, generatedFileIds } = createTool();
    const reportUsage = vi.fn();

    const result = await tool.handler({ prompt: 'Ein Wald' }, { reportUsage });

    expect(result).toEqual({ fileId: expect.stringMatching(/^file_/) });
    expect(mocks.generateImageWithBillingMock).toHaveBeenCalledWith(
      'image-model-1',
      'Ein Wald',
      'api-key-1',
      { size: '1024x1024', inputImages: [] },
    );
    expect(generatedFileIds).toEqual([(result as { fileId: string }).fileId]);
  });

  it('reports usage with zero tokens only after the file is stored', async () => {
    const { tool } = createTool();
    const reportUsage = vi.fn();

    await tool.handler({ prompt: 'Ein Wald' }, { reportUsage });

    expect(reportUsage).toHaveBeenCalledWith({
      modelId: 'image-model-1',
      usage: { completionTokens: 0, promptTokens: 0, totalTokens: 0 },
      priceInCents: 7,
      provider: 'test-provider',
      modelName: 'test-image',
    });
    expect(mocks.insertGeneratedImageFileMock.mock.invocationCallOrder[0]).toBeLessThan(
      reportUsage.mock.invocationCallOrder[0] ?? Infinity,
    );
  });

  it('records one usage per successful call and writes no usage row itself', async () => {
    const { tool } = createTool();
    const reportUsage = vi.fn();

    await tool.handler({ prompt: 'Ein Wald' }, { reportUsage });

    expect(reportUsage).toHaveBeenCalledTimes(1);
    expect(mocks.generateImageWithBillingMock).toHaveBeenCalledTimes(1);
    expect(mocks.insertGeneratedImageFileMock).toHaveBeenCalledTimes(1);
  });

  it('allows only one generation call per answer, even after a success', async () => {
    const { tool, generatedFileIds } = createTool();

    await tool.handler({ prompt: 'Erster Wald' });
    const second = await tool.handler({ prompt: 'Zweiter Wald' });

    expect(second).toEqual({ error: 'An image was already requested for this answer.' });
    expect(mocks.generateImageWithBillingMock).toHaveBeenCalledTimes(1);
    expect(generatedFileIds).toHaveLength(1);
  });

  it('counts a failed call as the one call for the answer', async () => {
    mocks.generateImageWithBillingMock.mockRejectedValueOnce(new Error('provider down'));
    const { tool } = createTool();

    const first = await tool.handler({ prompt: 'Ein Wald' });
    const second = await tool.handler({ prompt: 'Ein Wald' });

    expect(first).toEqual({ error: 'The image could not be generated.' });
    expect(second).toEqual({ error: 'An image was already requested for this answer.' });
    expect(mocks.generateImageWithBillingMock).toHaveBeenCalledTimes(1);
  });

  it('charges nothing and stores nothing when the provider fails', async () => {
    mocks.generateImageWithBillingMock.mockRejectedValueOnce(new Error('timeout'));
    const { tool, generatedFileIds } = createTool();
    const reportUsage = vi.fn();

    const result = await tool.handler({ prompt: 'Ein Wald' }, { reportUsage });

    expect(result).toEqual({ error: 'The image could not be generated.' });
    expect(reportUsage).not.toHaveBeenCalled();
    expect(mocks.uploadGeneratedImageMock).not.toHaveBeenCalled();
    expect(generatedFileIds).toEqual([]);
  });

  it('uses the square size when no aspect ratio is given and the requested one otherwise', async () => {
    const defaultTool = createTool().tool;
    await defaultTool.handler({ prompt: 'Ein Wald' });
    expect(mocks.generateImageWithBillingMock).toHaveBeenLastCalledWith(
      'image-model-1',
      'Ein Wald',
      'api-key-1',
      expect.objectContaining({ size: '1024x1024' }),
    );

    const portraitTool = createTool().tool;
    await portraitTool.handler({ prompt: 'Ein Wald', aspectRatio: 'portrait' });
    expect(mocks.generateImageWithBillingMock).toHaveBeenLastCalledWith(
      'image-model-1',
      'Ein Wald',
      'api-key-1',
      expect.objectContaining({ size: '1024x1536' }),
    );
  });

  it('rejects more than four reference images without generating', async () => {
    const files = ['a', 'b', 'c', 'd', 'e'].map((id) => imageFile(id));
    const { tool } = createTool({ relatedFileEntities: files });

    const result = await tool.handler({
      prompt: 'Ein Wald',
      referenceFileIds: ['a', 'b', 'c', 'd', 'e'],
    });

    expect(result).toEqual({ error: 'At most 4 reference images are allowed.' });
    expect(mocks.generateImageWithBillingMock).not.toHaveBeenCalled();
  });

  it('rejects a reference file that is not an image of this conversation', async () => {
    const { tool } = createTool({ relatedFileEntities: [imageFile('a')] });

    const result = await tool.handler({ prompt: 'Ein Wald', referenceFileIds: ['foreign'] });

    expect(result).toEqual({ error: 'A reference file is not an image of this conversation.' });
    expect(mocks.generateImageWithBillingMock).not.toHaveBeenCalled();
  });

  it('rejects references when the model cannot take input images', async () => {
    const textOnlyModel = { ...model, supportedImageFormats: [] } as LlmModel;
    const { tool } = createTool({
      relatedFileEntities: [imageFile('a')],
      supportedModel: textOnlyModel,
    });

    const result = await tool.handler({ prompt: 'Ein Wald', referenceFileIds: ['a'] });

    expect(result).toEqual({ error: 'The image model does not support reference images.' });
    expect(mocks.generateImageWithBillingMock).not.toHaveBeenCalled();
  });

  it('activity step shows the prompt below the title and no detail when arguments are invalid', () => {
    const step = generateImageActivity.createStep({
      id: 'call-1',
      name: 'generate_image',
      arguments: JSON.stringify({ prompt: 'Ein Wald' }),
    } as never);
    expect(step).toEqual({
      kind: 'tool',
      id: 'call-1',
      tool: 'generate_image',
      detail: 'Ein Wald',
      detailPlacement: 'below',
    });

    const invalid = generateImageActivity.createStep({
      id: 'call-2',
      name: 'generate_image',
      arguments: '{}',
    } as never);
    expect(invalid).toMatchObject({ detail: undefined });
  });

  it('parsePersistedResult keeps a stored success and a stored failure, and never throws on unknown shapes', () => {
    expect(generateImageActivity.parsePersistedResult({ fileId: 'file_1' })).toEqual({
      fileId: 'file_1',
    });
    expect(
      generateImageActivity.parsePersistedResult({ error: 'The image could not be generated.' }),
    ).toEqual({ error: 'The image could not be generated.' });
    expect(generateImageActivity.parsePersistedResult('boom')).toEqual({ error: 'boom' });
    expect(generateImageActivity.parsePersistedResult(null)).toBeUndefined();
    expect(generateImageActivity.parsePersistedResult(42)).toBeUndefined();
  });
});
