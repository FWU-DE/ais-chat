import { generateImageWithBilling } from '@ais-chat/ai-core';
import { linkFileToSharedChatConversation } from '@shared/db/functions/files';
import {
  releaseImageGeneration,
  reserveImageGeneration,
} from '@shared/db/functions/image-generation-quota';
import { storeImageAttachment } from '@shared/files/fileService';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchInputImages } from '@/utils/images/image-generation-input-files';

import { buildGenerateImageTool, generateImageActivity } from './generate-image-tool';

vi.mock('@ais-chat/ai-core', () => ({ generateImageWithBilling: vi.fn() }));
vi.mock('@shared/db/functions/files', () => ({ linkFileToSharedChatConversation: vi.fn() }));
vi.mock('@shared/db/functions/image-generation-quota', () => ({
  reserveImageGeneration: vi.fn(),
  releaseImageGeneration: vi.fn(),
}));
vi.mock('@shared/logging', () => ({ logError: vi.fn() }));
vi.mock(import('@/utils/images/image-generation-input-files'), async (importOriginal) => ({
  ...(await importOriginal()),
  fetchInputImages: vi.fn(),
}));
vi.mock('@shared/files/fileService', () => ({ storeImageAttachment: vi.fn() }));

const model = {
  id: 'image-model-1',
  supportedImageFormats: ['png'],
  imageGenerationConfig: {
    aspectRatio: { quadratic: '1024x1024', landscape: '1536x1024', portrait: '1024x1536' },
  },
};

const imageIds = ['earlier', 'b', 'c', 'd', 'e'];
const params = {
  model,
  apiKeyId: 'api-key',
  userId: 'user',
  relatedFileEntities: [
    ...imageIds.map((id) => ({ id, name: `${id}.png` })),
    { id: 'document', name: 'notes.pdf' },
  ],
};
const tool = buildGenerateImageTool(params);
const quota = { conversationId: 'conversation', limit: 1, shared: false };
const limitedTool = buildGenerateImageTool({ ...params, quota });

const prompt = 'Ein Wald';
const inputImages = [
  { data: Buffer.from('image'), mimeType: 'image/png', filename: 'earlier.png' },
];
const image = {
  data: ['aGVsbG8='],
  output_format: 'jpeg' as const,
  priceInCents: 7,
  provider: 'test-provider',
  modelName: 'test-image',
};

describe('generate image tool', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reserveImageGeneration).mockResolvedValue(true);
    vi.mocked(fetchInputImages).mockResolvedValue(inputImages);
    vi.mocked(generateImageWithBilling).mockResolvedValue(image);
    vi.mocked(storeImageAttachment).mockResolvedValue({ fileId: 'file_generated', key: 'key' });
  });

  it('offers one attempt per answer without putting file IDs in the tool definition', () => {
    const references = tool.definition.parameters.properties.referenceFileIds;
    expect(tool.oncePerRun).toBe(true);
    expect(references?.description).not.toContain('earlier');
    expect(references?.description).not.toContain('document');
  });

  it('edits an earlier image, returns the new file ID and reports the cost once', async () => {
    const reportUsage = vi.fn();
    const abortSignal = new AbortController().signal;
    const result = await tool.handler(
      { prompt, referenceFileIds: ['earlier'] },
      { reportUsage, abortSignal },
    );

    expect(result).toEqual({ fileId: 'file_generated' });
    expect(fetchInputImages).toHaveBeenCalledWith({ inputFileIds: ['earlier'], userId: 'user' });
    expect(generateImageWithBilling).toHaveBeenCalledExactlyOnceWith(
      model.id,
      prompt,
      'api-key',
      {
        size: '1024x1024',
        inputImages,
        signal: abortSignal,
      },
      undefined,
    );
    expect(storeImageAttachment).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ userId: 'user', metadata: { generatedImage: true } }),
    );
    expect(reportUsage).toHaveBeenCalledExactlyOnceWith({
      modelId: model.id,
      usage: { completionTokens: 0, promptTokens: 0, totalTokens: 0 },
      priceInCents: image.priceInCents,
      provider: image.provider,
      modelName: image.modelName,
    });
  });

  it('keeps reference images and generated files in the anonymous conversation', async () => {
    const shared = buildGenerateImageTool({ ...params, quota: { ...quota, shared: true } });
    const result = await shared.handler({ prompt, referenceFileIds: ['earlier'] });

    expect(fetchInputImages).toHaveBeenCalledWith({
      inputFileIds: ['earlier'],
      userId: null,
      sharedSessionId: quota.conversationId,
    });
    expect(storeImageAttachment).toHaveBeenCalledWith(expect.objectContaining({ userId: null }));
    expect(linkFileToSharedChatConversation).toHaveBeenCalledWith({
      conversationId: quota.conversationId,
      fileId: 'file_generated',
    });
    expect(result).toEqual({ fileId: 'file_generated' });
  });

  it('stops before billing if another request claimed the last image', async () => {
    vi.mocked(reserveImageGeneration).mockResolvedValueOnce(false);
    expect(await limitedTool.handler({ prompt })).toMatchObject({
      error: expect.stringContaining('exhausted'),
    });
    expect(generateImageWithBilling).not.toHaveBeenCalled();
    expect(releaseImageGeneration).not.toHaveBeenCalled();
  });

  it('reports the billed cost once even when storage fails', async () => {
    vi.mocked(storeImageAttachment).mockRejectedValueOnce(new Error('Upload failed'));
    const reportUsage = vi.fn();

    const result = await limitedTool.handler({ prompt }, { reportUsage });

    expect(result).toEqual({ error: 'The image could not be generated.' });
    expect(releaseImageGeneration).not.toHaveBeenCalled();
    expect(reportUsage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ modelId: model.id, priceInCents: image.priceInCents }),
    );
  });

  it('uses the requested aspect ratio', async () => {
    await tool.handler({ prompt, aspectRatio: 'portrait' });
    expect(generateImageWithBilling).toHaveBeenCalledWith(
      model.id,
      prompt,
      'api-key',
      expect.objectContaining({ size: '1024x1536' }),
      undefined,
    );
  });

  it.each(['foreign', 'document'])(
    'rejects mixed references including %s before loading',
    async (id) => {
      const result = await tool.handler({ prompt, referenceFileIds: ['earlier', id] });
      expect(result).toEqual({ error: 'A reference file is not an image of this conversation.' });
      expect(fetchInputImages).not.toHaveBeenCalled();
      expect(generateImageWithBilling).not.toHaveBeenCalled();
    },
  );

  it('returns the validation error without calling the provider', async () => {
    const result = await tool.handler({ prompt, referenceFileIds: imageIds });
    expect(result).toEqual({ error: 'At most 4 reference images are allowed.' });
    expect(generateImageWithBilling).not.toHaveBeenCalled();
  });

  it('charges nothing and stores nothing when the provider fails', async () => {
    vi.mocked(generateImageWithBilling).mockRejectedValueOnce(new Error('timeout'));
    const reportUsage = vi.fn();
    const result = await limitedTool.handler({ prompt }, { reportUsage });

    expect(releaseImageGeneration).toHaveBeenCalledExactlyOnceWith(quota);
    expect(result).toEqual({ error: 'The image could not be generated.' });
    expect(reportUsage).not.toHaveBeenCalled();
    expect(storeImageAttachment).not.toHaveBeenCalled();
  });

  it('keeps the safe error if releasing an unbilled slot also fails', async () => {
    vi.mocked(generateImageWithBilling).mockRejectedValueOnce(new Error('timeout'));
    vi.mocked(releaseImageGeneration).mockRejectedValueOnce(new Error('private database details'));

    const result = await limitedTool.handler({ prompt });

    expect(releaseImageGeneration).toHaveBeenCalledExactlyOnceWith(quota);
    expect(result).toEqual({ error: 'The image could not be generated.' });
  });

  it('shows the prompt and result ID in activity and tolerates invalid arguments', () => {
    const call = { id: 'call', name: 'generate_image', arguments: JSON.stringify({ prompt }) };
    const step = generateImageActivity.createStep(call);
    expect(step).toMatchObject({ tool: call.name, detail: prompt, detailPlacement: 'below' });
    expect(generateImageActivity.applyResult?.(step, { fileId: 'file_1' })).toMatchObject({
      generatedImageId: 'file_1',
    });
    expect(generateImageActivity.createStep({ ...call, arguments: '{}' }).detail).toBeUndefined();
  });
});
