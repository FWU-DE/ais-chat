import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dbGetFilesInIdsMock: vi.fn(),
  dbGetMappedSharedChatFileIdsMock: vi.fn(),
}));

vi.mock('@shared/db/functions/files', () => ({
  dbGetFilesInIds: mocks.dbGetFilesInIdsMock,
}));

vi.mock('@shared/db/functions/shared-chat-conversation', () => ({
  dbGetMappedSharedChatFileIds: mocks.dbGetMappedSharedChatFileIdsMock,
}));

const relatedFile = {
  id: 'related-file',
  name: 'context.pdf',
  type: 'pdf',
  size: 10,
  createdAt: new Date('2026-01-01'),
  metadata: null,
  userId: null,
};

const uploadedFile = {
  id: 'uploaded-file',
  name: 'photo.png',
  type: 'png',
  size: 11,
  createdAt: new Date('2026-01-02'),
  metadata: {},
  userId: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.dbGetMappedSharedChatFileIdsMock.mockResolvedValue([{ fileId: uploadedFile.id }]);
});

describe('combineSharedRelatedFiles', () => {
  it('returns related files unchanged when no fileIds are provided', async () => {
    const { combineSharedRelatedFiles } = await import('./shared-chat-file-service');

    const result = await combineSharedRelatedFiles({
      relatedFileEntities: [relatedFile],
      fileIds: undefined,
      sharedSessionId: 'session-1',
    });

    expect(result).toEqual([relatedFile]);
    expect(mocks.dbGetFilesInIdsMock).not.toHaveBeenCalled();
  });

  it('throws when sharedSessionId is missing for uploaded files', async () => {
    const { combineSharedRelatedFiles } = await import('./shared-chat-file-service');

    await expect(
      combineSharedRelatedFiles({
        relatedFileEntities: [relatedFile],
        fileIds: ['uploaded-file'],
      }),
    ).rejects.toThrow('Not authorized to use uploaded files');

    expect(mocks.dbGetFilesInIdsMock).not.toHaveBeenCalled();
  });

  it('keeps earlier uploads and generated images on their original messages', async () => {
    const generated = { ...uploadedFile, id: 'generated', metadata: { generatedImage: true } };
    mocks.dbGetFilesInIdsMock.mockResolvedValue([uploadedFile, generated]);
    mocks.dbGetMappedSharedChatFileIdsMock.mockResolvedValue([
      { fileId: generated.id, messageId: 'assistant-message-1' },
      { fileId: uploadedFile.id, messageId: 'user-message-1' },
    ]);
    const { combineSharedRelatedFiles } = await import('./shared-chat-file-service');

    const result = await combineSharedRelatedFiles({
      relatedFileEntities: [relatedFile],
      fileIds: [uploadedFile.id, generated.id],
      sharedSessionId: 'session-1',
    });

    expect(result).toEqual([
      relatedFile,
      { ...uploadedFile, conversationMessageId: 'user-message-1' },
      { ...generated, conversationMessageId: 'assistant-message-1' },
    ]);
  });

  it('excludes files that have not yet been attached to a message', async () => {
    mocks.dbGetFilesInIdsMock.mockResolvedValue([uploadedFile]);
    mocks.dbGetMappedSharedChatFileIdsMock.mockResolvedValue([
      { fileId: uploadedFile.id, messageId: null },
    ]);
    const { combineSharedRelatedFiles } = await import('./shared-chat-file-service');

    const result = await combineSharedRelatedFiles({
      relatedFileEntities: [relatedFile],
      fileIds: ['uploaded-file'],
      sharedSessionId: 'session-1',
    });

    expect(result).toEqual([relatedFile]);
  });

  it('throws when uploaded file is mapped to another conversation', async () => {
    mocks.dbGetFilesInIdsMock.mockResolvedValue([uploadedFile]);
    mocks.dbGetMappedSharedChatFileIdsMock.mockResolvedValue([]);

    const { combineSharedRelatedFiles } = await import('./shared-chat-file-service');

    await expect(
      combineSharedRelatedFiles({
        relatedFileEntities: [relatedFile],
        fileIds: ['uploaded-file'],
        sharedSessionId: 'session-1',
      }),
    ).rejects.toThrow('Not authorized to access this file');
  });

  it('rejects a batch if one upload has no mapping in the current conversation', async () => {
    const unmappedFile = { ...uploadedFile, id: 'unmapped-file' };
    const fileIds = [uploadedFile.id, unmappedFile.id];
    mocks.dbGetFilesInIdsMock.mockResolvedValue([uploadedFile, unmappedFile]);

    const { combineSharedRelatedFiles } = await import('./shared-chat-file-service');

    await expect(
      combineSharedRelatedFiles({
        relatedFileEntities: [relatedFile],
        fileIds,
        sharedSessionId: 'session-1',
      }),
    ).rejects.toThrow('Not authorized to access this file');
    expect(mocks.dbGetMappedSharedChatFileIdsMock).toHaveBeenCalledWith({
      conversationId: 'session-1',
      fileIds,
    });
  });
});
