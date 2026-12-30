import { generateImageWithBilling, type ToolParameters } from '@ais-chat/ai-core';
import { storeImageAttachment } from '@shared/files/fileService';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchInputImages } from '@/utils/images/image-generation-input-files';

import { buildGenerateImageTool, generateImageActivity } from './generate-image-tool';

vi.mock('@ais-chat/ai-core', () => ({ generateImageWithBilling: vi.fn() }));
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
const tool = buildGenerateImageTool({
  model,
  apiKeyId: 'api-key',
  userId: 'user',
  relatedFileEntities: [
    ...imageIds.map((id) => ({ id, name: `${id}.png` })),
    { id: 'document', name: 'notes.pdf' },
  ],
});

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
    vi.mocked(fetchInputImages).mockResolvedValue(inputImages);
    vi.mocked(generateImageWithBilling).mockResolvedValue(image);
    vi.mocked(storeImageAttachment).mockResolvedValue({ fileId: 'file_generated', key: 'key' });
  });

  it('offers one attempt per answer without putting file IDs in the tool definition', () => {
    const references = (tool.definition.parameters as ToolParameters).properties.referenceFileIds;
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

  it('reports the billed cost once even when storage fails', async () => {
    vi.mocked(storeImageAttachment).mockRejectedValueOnce(new Error('Upload failed'));
    const reportUsage = vi.fn();

    const result = await tool.handler({ prompt }, { reportUsage });

    expect(result).toEqual({ error: 'The image could not be generated.' });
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
    const result = await tool.handler({ prompt }, { reportUsage });

    expect(result).toEqual({ error: 'The image could not be generated.' });
    expect(reportUsage).not.toHaveBeenCalled();
    expect(storeImageAttachment).not.toHaveBeenCalled();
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

  describe('in a shared chat session', () => {
    const sessionTool = buildGenerateImageTool({
      model,
      apiKeyId: 'api-key',
      userId: 'teacher',
      relatedFileEntities: [{ id: 'session-image', name: 'upload.png' }],
      sharedSession: { sharedSessionId: 'session-1' },
    });

    it('stores the image without a user', async () => {
      const result = await sessionTool.handler({ prompt });

      expect(result).toEqual({ fileId: 'file_generated' });
      expect(storeImageAttachment).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ userId: null, metadata: { generatedImage: true } }),
      );
    });

    it('loads reference images by session and never by the teacher', async () => {
      await sessionTool.handler({ prompt, referenceFileIds: ['session-image'] });

      expect(fetchInputImages).toHaveBeenCalledExactlyOnceWith({
        inputFileIds: ['session-image'],
        sharedSessionId: 'session-1',
      });
    });

    it('rejects a reference image that is not in the list of the session', async () => {
      const result = await sessionTool.handler({ prompt, referenceFileIds: ['teacher-material'] });

      expect(result).toEqual({ error: 'A reference file is not an image of this conversation.' });
      expect(fetchInputImages).not.toHaveBeenCalled();
      expect(generateImageWithBilling).not.toHaveBeenCalled();
    });

    it('charges nothing when the provider fails', async () => {
      vi.mocked(generateImageWithBilling).mockRejectedValueOnce(new Error('timeout'));
      const reportUsage = vi.fn();

      const result = await sessionTool.handler({ prompt }, { reportUsage });

      expect(result).toEqual({ error: 'The image could not be generated.' });
      expect(reportUsage).not.toHaveBeenCalled();
    });
  });
});
