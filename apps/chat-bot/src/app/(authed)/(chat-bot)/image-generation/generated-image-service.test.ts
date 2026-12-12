import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  uploadFileToS3Mock: vi.fn(),
  deleteFileFromS3Mock: vi.fn(),
  dbInsertFileMock: vi.fn(),
  logErrorMock: vi.fn(),
}));

vi.mock('@shared/s3', () => ({
  uploadFileToS3: mocks.uploadFileToS3Mock,
  deleteFileFromS3: mocks.deleteFileFromS3Mock,
}));

vi.mock('@shared/db/functions/files', () => ({
  dbInsertFile: mocks.dbInsertFileMock,
}));

vi.mock('@shared/logging', () => ({
  logError: mocks.logErrorMock,
}));

import { persistGeneratedImage } from './generated-image-service';

const args = { fileId: 'file_1', imageBuffer: Buffer.from('png'), userId: 'user-1' };

describe('persistGeneratedImage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.uploadFileToS3Mock.mockResolvedValue(undefined);
    mocks.deleteFileFromS3Mock.mockResolvedValue(undefined);
    mocks.dbInsertFileMock.mockResolvedValue(undefined);
  });

  it('uploads the image, records its file row and returns the storage key', async () => {
    const key = await persistGeneratedImage(args);

    expect(key).toBe('message_attachments/file_1');
    expect(mocks.uploadFileToS3Mock).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'message_attachments/file_1' }),
    );
    expect(mocks.dbInsertFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'file_1', userId: 'user-1', type: 'image/png' }),
    );
    expect(mocks.deleteFileFromS3Mock).not.toHaveBeenCalled();
  });

  it('stores the metadata with the file record', async () => {
    await persistGeneratedImage({ ...args, metadata: { generatedImage: true } });

    expect(mocks.dbInsertFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { generatedImage: true } }),
    );
  });

  it('deletes the uploaded object and rethrows when the file row cannot be written', async () => {
    const insertError = new Error('db down');
    mocks.dbInsertFileMock.mockRejectedValue(insertError);

    await expect(persistGeneratedImage(args)).rejects.toBe(insertError);

    expect(mocks.deleteFileFromS3Mock).toHaveBeenCalledWith({
      key: 'message_attachments/file_1',
    });
  });
});
