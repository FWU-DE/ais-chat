import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChatMessage } from '@/types/chat';

const mocks = vi.hoisted(() => ({
  dbGetFilesInIdsMock: vi.fn(),
  linkFilesToSharedChatMessageMock: vi.fn(),
  dbGetOrCreateSharedChatConversationMock: vi.fn(),
  dbGetSharedChatConversationMessagesMock: vi.fn(),
  dbGetSharedChatConversationMessageFileIdsMock: vi.fn(),
  dbInsertSharedChatContentMock: vi.fn(),
  dbInsertSharedChatContentBatchMock: vi.fn(),
  dbDeleteRegeneratedSharedChatMessagesMock: vi.fn(),
}));

vi.mock('@shared/db/functions/files', () => ({
  dbGetFilesInIds: mocks.dbGetFilesInIdsMock,
  linkFilesToSharedChatMessage: mocks.linkFilesToSharedChatMessageMock,
}));

vi.mock('@shared/db/functions/shared-chat-conversation', () => ({
  dbGetOrCreateSharedChatConversation: mocks.dbGetOrCreateSharedChatConversationMock,
  dbGetSharedChatConversation: vi.fn(),
  dbGetSharedChatConversationMessageFileIds: mocks.dbGetSharedChatConversationMessageFileIdsMock,
  dbGetSharedChatConversationMessages: mocks.dbGetSharedChatConversationMessagesMock,
  dbInsertSharedChatContent: mocks.dbInsertSharedChatContentMock,
  dbInsertSharedChatContentBatch: mocks.dbInsertSharedChatContentBatchMock,
  dbDeleteRegeneratedSharedChatMessages: mocks.dbDeleteRegeneratedSharedChatMessagesMock,
}));

vi.mock('./shared-chat-file-service', () => ({
  verifySharedChatFileAccess: vi.fn(),
}));

const fileRecord = (id: string, metadata: Record<string, unknown> | null) => ({
  id,
  name: `${id}.png`,
  type: 'png',
  size: 5,
  metadata,
});

const userMessage: ChatMessage = { id: 'message-1', role: 'user', content: 'Zeichne einen Wald' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.dbGetOrCreateSharedChatConversationMock.mockResolvedValue({ id: 'session-1' });
  mocks.dbGetSharedChatConversationMessagesMock.mockResolvedValue([]);
  mocks.dbGetSharedChatConversationMessageFileIdsMock.mockResolvedValue([]);
  mocks.dbInsertSharedChatContentMock.mockResolvedValue({ id: userMessage.id });
  mocks.dbInsertSharedChatContentBatchMock.mockResolvedValue([]);
  mocks.linkFilesToSharedChatMessageMock.mockResolvedValue(undefined);
});

// The first import loads the service with its dependencies, which can exceed the default timeout.
beforeAll(async () => {
  await import('./shared-chat-conversation-service');
}, 30_000);

async function prepare() {
  const { prepareSharedChatConversation } = await import('./shared-chat-conversation-service');
  return prepareSharedChatConversation({
    sharedSessionId: 'session-1',
    inviteCode: 'invite-code',
    entityType: 'character',
    entityId: 'character-1',
    userMessage,
  });
}

const agentLoopMessages = [{ role: 'assistant' as const, content: 'Hier ist das Bild.' }];

describe('prepareSharedChatConversation persistResponse', () => {
  it('returns the session ID so that generated images can be tied to it', async () => {
    const conversation = await prepare();

    expect(conversation.sharedSessionId).toBe('session-1');
  });

  it('attaches a generated image of the session to the saved answer', async () => {
    const conversation = await prepare();
    mocks.linkFilesToSharedChatMessageMock.mockClear();

    await conversation.persistResponse({
      assistantMessageId: 'answer-1',
      agentLoopMessages,
      generatedImageId: 'file_generated',
    });

    expect(mocks.dbInsertSharedChatContentBatchMock).toHaveBeenCalledTimes(1);
    expect(mocks.linkFilesToSharedChatMessageMock).toHaveBeenCalledExactlyOnceWith({
      conversationMessageId: 'answer-1',
      conversationId: 'session-1',
      fileIds: ['file_generated'],
    });
  });

  it('attaches the image only after the answer is saved', async () => {
    const conversation = await prepare();
    mocks.linkFilesToSharedChatMessageMock.mockClear();
    const order: string[] = [];
    mocks.dbInsertSharedChatContentBatchMock.mockImplementation(async () => {
      order.push('save answer');
      return [];
    });
    mocks.linkFilesToSharedChatMessageMock.mockImplementation(async () => {
      order.push('attach image');
    });

    await conversation.persistResponse({
      assistantMessageId: 'answer-1',
      agentLoopMessages,
      generatedImageId: 'file_generated',
    });

    expect(order).toEqual(['save answer', 'attach image']);
  });

  it('attaches nothing when no image was generated', async () => {
    const conversation = await prepare();
    mocks.linkFilesToSharedChatMessageMock.mockClear();

    await conversation.persistResponse({ assistantMessageId: 'answer-1', agentLoopMessages });

    expect(mocks.linkFilesToSharedChatMessageMock).not.toHaveBeenCalled();
  });
});

describe('loadSharedChatConversationMessages files', () => {
  const dbGetSharedChatConversationMock = vi.fn();

  async function load() {
    const mod = await import('./shared-chat-conversation-service');
    return mod.loadSharedChatConversationMessages({
      sharedSessionId: 'session-1',
      inviteCode: 'invite-code',
      entityType: 'character',
      entityId: 'character-1',
    });
  }

  beforeEach(async () => {
    const sharedConversation = await import('@shared/db/functions/shared-chat-conversation');
    vi.mocked(sharedConversation.dbGetSharedChatConversation).mockImplementation(
      dbGetSharedChatConversationMock,
    );
    dbGetSharedChatConversationMock.mockResolvedValue({ id: 'session-1' });
    mocks.dbGetSharedChatConversationMessagesMock.mockResolvedValue([]);
    mocks.dbGetSharedChatConversationMessageFileIdsMock.mockResolvedValue([
      { messageId: 'answer-1', fileId: 'generated' },
      { messageId: 'message-1', fileId: 'upload' },
    ]);
    mocks.dbGetFilesInIdsMock.mockResolvedValue([
      fileRecord('generated', { generatedImage: true, internal: 'secret' }),
      fileRecord('upload', null),
    ]);
  });

  it('marks generated images so the page can show the AI label after a reload', async () => {
    const { filesByMessageId } = await load();

    expect(filesByMessageId.find((entry) => entry.messageId === 'answer-1')?.files[0]).toEqual(
      expect.objectContaining({ id: 'generated', isGeneratedImage: true }),
    );
  });

  it('does not mark uploads as generated', async () => {
    const { filesByMessageId } = await load();

    expect(filesByMessageId.find((entry) => entry.messageId === 'message-1')?.files[0]).toEqual(
      expect.objectContaining({ id: 'upload', isGeneratedImage: false }),
    );
  });

  it('exposes nothing else from the file metadata to the student', async () => {
    const { filesByMessageId } = await load();

    expect(JSON.stringify(filesByMessageId)).not.toContain('secret');
  });
});
