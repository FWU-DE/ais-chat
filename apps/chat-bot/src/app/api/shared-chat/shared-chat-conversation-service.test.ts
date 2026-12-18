import { ForbiddenError } from '@shared/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  loadSharedChatConversationMessages,
  prepareSharedChatConversation,
} from './shared-chat-conversation-service';

const mocks = vi.hoisted(() => ({
  dbGetFilesInIds: vi.fn(),
  linkFilesToSharedChatMessage: vi.fn(),
  dbInsertSharedChatContentBatch: vi.fn(),
  dbGetSharedChatConversationMessageFileIds: vi.fn(),
}));

vi.mock('@shared/db/functions/files', () => ({
  dbGetFilesInIds: mocks.dbGetFilesInIds,
  linkFilesToSharedChatMessage: mocks.linkFilesToSharedChatMessage,
}));
vi.mock('@shared/db/functions/shared-chat-conversation', () => ({
  dbGetOrCreateSharedChatConversation: async () => ({ id: 'session' }),
  dbGetSharedChatConversation: async () => ({ id: 'session' }),
  dbGetSharedChatConversationMessages: async () => [],
  dbInsertSharedChatContent: async () => ({ id: 'user' }),
  dbInsertSharedChatContentBatch: mocks.dbInsertSharedChatContentBatch,
  dbGetSharedChatConversationMessageFileIds: mocks.dbGetSharedChatConversationMessageFileIds,
}));
vi.mock('@/utils/chat/messages', () => ({ getActivitySteps: () => new Map() }));

const request = {
  sharedSessionId: 'session',
  inviteCode: 'invite',
  entityId: 'character',
  entityType: 'character',
  userMessage: { id: 'user', role: 'user', content: 'Draw a bird' },
} as const;

const response = {
  assistantMessageId: 'reply',
  agentLoopMessages: [{ role: 'assistant' as const, content: '![bird](attachment://bird)' }],
  generatedImageId: 'bird',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.dbGetSharedChatConversationMessageFileIds.mockResolvedValue([]);
});

describe('shared chat images', () => {
  it('links the session image to the final assistant reply', async () => {
    mocks.dbInsertSharedChatContentBatch.mockResolvedValue([{ id: 'reply' }]);
    const prepared = await prepareSharedChatConversation(request);
    expect(prepared.conversation.id).toBe('session');

    await prepared.persistResponse(response);

    expect(mocks.linkFilesToSharedChatMessage).toHaveBeenCalledWith({
      conversationId: 'session',
      conversationMessageId: 'reply',
      fileIds: ['bird'],
    });
  });

  it('does not link an image if a conflicting turn prevented the reply from being stored', async () => {
    mocks.dbInsertSharedChatContentBatch.mockResolvedValue([]);
    const prepared = await prepareSharedChatConversation(request);
    await prepared.persistResponse(response);
    expect(mocks.linkFilesToSharedChatMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ fileIds: ['bird'] }),
    );
  });

  it('exposes only the generated flag from image metadata on reload', async () => {
    const image = { id: 'bird', name: 'bird.png', type: 'image/png', size: 12 };
    const upload = { ...image, id: 'upload' };
    mocks.dbGetSharedChatConversationMessageFileIds.mockResolvedValue([
      { fileId: upload.id, messageId: 'user' },
      { fileId: image.id, messageId: 'reply' },
    ]);
    mocks.dbGetFilesInIds.mockResolvedValue([
      { ...upload, userId: null, metadata: { generatedImage: 'true', description: 'private' } },
      { ...image, userId: null, metadata: { generatedImage: true, prompt: 'private' } },
    ]);

    const history = await loadSharedChatConversationMessages(request);

    expect(history.filesByMessageId).toEqual([
      { messageId: 'user', files: [upload] },
      { messageId: 'reply', files: [{ ...image, metadata: { generatedImage: true } }] },
    ]);
  });

  it('refuses to return a teacher-owned file even if it is mapped to the session', async () => {
    mocks.dbGetSharedChatConversationMessageFileIds.mockResolvedValue([
      { fileId: 'private', messageId: 'reply' },
    ]);
    mocks.dbGetFilesInIds.mockResolvedValue([{ id: 'private', userId: 'teacher' }]);
    await expect(loadSharedChatConversationMessages(request)).rejects.toThrow(ForbiddenError);
  });
});
