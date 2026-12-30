import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createConversationDocxBlobMock: vi.fn() }));

vi.mock('@/utils/document-generation', () => ({
  createConversationDocxBlob: mocks.createConversationDocxBlobMock,
}));

import { fetchSharedConversationDownload } from './download-shared-conversation-button';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createConversationDocxBlobMock.mockResolvedValue(new Blob(['docx']));
});

const params = {
  conversationMessages: [],
  sharedConversationName: 'Wald',
  fileMapping: new Map(),
  imageUrl: (file: { id: string }) => `/session/${file.id}`,
};

describe('fetchSharedConversationDownload', () => {
  it('passes the images the student removed the AI label from to the export', async () => {
    const hiddenBadgeFileIds = new Set(['file_1']);

    await fetchSharedConversationDownload({ ...params, hiddenBadgeFileIds });

    expect(mocks.createConversationDocxBlobMock).toHaveBeenCalledWith(
      expect.objectContaining({ hiddenBadgeFileIds, imageUrl: params.imageUrl }),
    );
  });

  it('leaves the label on every image when the student removed none', async () => {
    await fetchSharedConversationDownload(params);

    expect(mocks.createConversationDocxBlobMock).toHaveBeenCalledWith(
      expect.objectContaining({ hiddenBadgeFileIds: undefined }),
    );
  });
});
