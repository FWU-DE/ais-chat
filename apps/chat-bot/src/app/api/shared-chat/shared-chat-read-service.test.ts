import { ForbiddenError } from '@shared/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { verifySharedChatImageAccess } from './shared-chat-read-service';

const mocks = vi.hoisted(() => ({
  getSharedChatEntity: vi.fn(),
  dbGetFilesInIds: vi.fn(),
  dbGetSharedChatConversation: vi.fn(),
  dbGetMappedSharedChatFileIds: vi.fn(),
}));

vi.mock('./shared-chat-get-entity', () => ({ getSharedChatEntity: mocks.getSharedChatEntity }));
vi.mock('@shared/db/functions/files', () => ({ dbGetFilesInIds: mocks.dbGetFilesInIds }));
vi.mock('@shared/db/functions/shared-chat-conversation', () => ({
  dbGetSharedChatConversation: mocks.dbGetSharedChatConversation,
  dbGetMappedSharedChatFileIds: mocks.dbGetMappedSharedChatFileIds,
}));

const request = {
  inviteCode: 'invite',
  entityType: 'character',
  entityId: 'character-1',
  fileId: 'file-1',
  sharedSessionId: 'session-1',
} as const;

const activeEntity = {
  id: request.entityId,
  expiredAt: new Date('2099-01-01'),
  isDeleted: false,
  suspended: false,
  manuallyStoppedAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSharedChatEntity.mockResolvedValue(activeEntity);
  mocks.dbGetSharedChatConversation.mockResolvedValue({ id: request.sharedSessionId });
  mocks.dbGetFilesInIds.mockResolvedValue([{ id: request.fileId, userId: null }]);
  mocks.dbGetMappedSharedChatFileIds.mockResolvedValue([{ fileId: request.fileId }]);
});

describe('verifySharedChatImageAccess', () => {
  it('throws when shared session id is empty', async () => {
    await expect(
      verifySharedChatImageAccess({ ...request, sharedSessionId: '  ' }),
    ).rejects.toThrow(ForbiddenError);

    expect(mocks.getSharedChatEntity).not.toHaveBeenCalled();
    expect(mocks.dbGetFilesInIds).not.toHaveBeenCalled();
  });

  it('accepts an image mapped to the conversation', async () => {
    await expect(verifySharedChatImageAccess(request)).resolves.toBeUndefined();
    expect(mocks.dbGetSharedChatConversation).toHaveBeenCalledWith({
      conversationId: request.sharedSessionId,
      inviteCode: request.inviteCode,
      entityType: request.entityType,
      entityId: request.entityId,
    });
  });

  it('rejects missing files', async () => {
    mocks.dbGetFilesInIds.mockResolvedValue([]);
    await expect(verifySharedChatImageAccess(request)).rejects.toThrow('File not found');
  });

  describe.each([false, true])('allowExport=%s', (allowExport) => {
    const imageRequest = { ...request, allowExport };

    it('rejects sessions that do not belong to this share', async () => {
      mocks.dbGetSharedChatConversation.mockResolvedValue(undefined);
      await expect(verifySharedChatImageAccess(imageRequest)).rejects.toThrow(ForbiddenError);
    });

    it('rejects an image from another conversation under the same invite', async () => {
      mocks.dbGetMappedSharedChatFileIds.mockResolvedValue([]);
      await expect(verifySharedChatImageAccess(imageRequest)).rejects.toThrow(ForbiddenError);
      expect(mocks.dbGetMappedSharedChatFileIds).toHaveBeenCalledWith({
        conversationId: request.sharedSessionId,
        fileIds: [request.fileId],
      });
    });

    it('rejects files belonging to a user', async () => {
      mocks.dbGetFilesInIds.mockResolvedValue([{ id: request.fileId, userId: 'user-1' }]);
      await expect(verifySharedChatImageAccess(imageRequest)).rejects.toThrow(ForbiddenError);
    });
  });

  it('allows access after expiry only for exports', async () => {
    mocks.getSharedChatEntity.mockResolvedValue({ ...activeEntity, expiredAt: new Date(0) });
    await expect(verifySharedChatImageAccess(request)).rejects.toThrow(ForbiddenError);
    await expect(
      verifySharedChatImageAccess({ ...request, allowExport: true }),
    ).resolves.toBeUndefined();
  });
});
