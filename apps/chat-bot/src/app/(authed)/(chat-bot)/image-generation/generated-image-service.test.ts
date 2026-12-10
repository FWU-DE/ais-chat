import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dbInsertFile: vi.fn(),
}));

vi.mock('@shared/db/functions/files', () => ({
  dbInsertFile: mocks.dbInsertFile,
}));

import { insertGeneratedImageFile } from './generated-image-service';

describe('insertGeneratedImageFile', () => {
  beforeEach(() => {
    mocks.dbInsertFile.mockReset();
    mocks.dbInsertFile.mockResolvedValue(undefined);
  });

  it('stores the metadata with the file record', async () => {
    await insertGeneratedImageFile({
      fileId: 'file_abc',
      imageBuffer: Buffer.from('png'),
      userId: 'user-1',
      metadata: { generatedImage: true },
    });

    expect(mocks.dbInsertFile).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'file_abc',
        type: 'image/png',
        size: 3,
        userId: 'user-1',
        metadata: { generatedImage: true },
      }),
    );
  });

  it('stores no metadata when none is given', async () => {
    await insertGeneratedImageFile({
      fileId: 'file_abc',
      imageBuffer: Buffer.from('png'),
      userId: 'user-1',
    });

    expect(mocks.dbInsertFile).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: undefined }),
    );
  });
});
