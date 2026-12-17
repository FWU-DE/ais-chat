import { generateImageWithBilling } from '@ais-chat/ai-core';
import type { ImageResponse } from '@ais-chat/ai-core/images/types';
import { dbInsertFile } from '@shared/db/functions/files';
import { deleteFileFromS3, uploadFileToS3 } from '@shared/s3';
import { describe, expect, it, vi } from 'vitest';

import { generateAndStoreImage } from './generated-image-service';

vi.mock('@ais-chat/ai-core', () => ({ generateImageWithBilling: vi.fn() }));
vi.mock('@shared/s3', () => ({ uploadFileToS3: vi.fn(), deleteFileFromS3: vi.fn() }));
vi.mock('@shared/db/functions/files', () => ({ dbInsertFile: vi.fn() }));
vi.mock('@shared/logging', () => ({ logError: vi.fn() }));
vi.mock('@shared/random/randomService', () => ({ cnanoid: () => '1' }));

const bytes = Buffer.from('original provider bytes');
const request = {
  userId: 'user-1',
  apiKeyId: 'api-key',
  modelId: 'model-1',
  prompt: 'A red square',
  options: { size: 'auto' },
  reportUsage: vi.fn(),
};

function mockImage(format?: ImageResponse['output_format']) {
  vi.mocked(generateImageWithBilling).mockResolvedValueOnce({
    data: [bytes.toString('base64')],
    output_format: format,
    priceInCents: 7,
    provider: 'test',
    modelName: 'image-model',
  });
}

describe('generateAndStoreImage', () => {
  it.each([undefined, 'png', 'jpeg', 'webp'] as const)(
    'stores the original bytes with the reported format %s',
    async (format) => {
      const metadata = { generatedImage: true };
      const extension = format ?? 'png';
      const contentType = `image/${extension}`;
      mockImage(format);
      const file = await generateAndStoreImage({ ...request, metadata });

      expect(file).toEqual({ fileId: 'file_1', key: 'message_attachments/file_1' });
      expect(uploadFileToS3).toHaveBeenCalledWith({ key: file.key, body: bytes, contentType });
      expect(vi.mocked(dbInsertFile).mock.lastCall?.[0]).toMatchObject({
        id: file.fileId,
        userId: request.userId,
        name: expect.stringMatching(new RegExp(`^generated_image_\\d+\\.${extension}$`)),
        type: contentType,
        size: bytes.length,
        metadata,
      });
    },
  );

  it.each(['svg', 'gif'] as const)('rejects %s before uploading', async (format) => {
    mockImage(format);
    await expect(generateAndStoreImage(request)).rejects.toThrow(
      'Unsupported generated image format',
    );
    expect(request.reportUsage).toHaveBeenCalledOnce();
    expect(uploadFileToS3).not.toHaveBeenCalled();
  });

  it('keeps the charge and removes the upload if the file insert fails', async () => {
    const insertError = new Error('db down');
    vi.mocked(dbInsertFile).mockRejectedValueOnce(insertError);
    vi.mocked(deleteFileFromS3).mockResolvedValueOnce(undefined);

    mockImage('png');
    await expect(generateAndStoreImage(request)).rejects.toBe(insertError);

    expect(request.reportUsage).toHaveBeenCalledOnce();
    expect(deleteFileFromS3).toHaveBeenCalledWith({ key: 'message_attachments/file_1' });
  });
});
