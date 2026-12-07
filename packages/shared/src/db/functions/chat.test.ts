import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  transaction: vi.fn(),
  select: vi.fn(),
  logError: vi.fn(),
}));

vi.mock('..', () => ({
  db: {
    insert: mocks.insert,
    update: mocks.update,
    transaction: mocks.transaction,
    select: mocks.select,
  },
}));

vi.mock('../../logging/logging', () => ({
  logError: mocks.logError,
}));

import {
  ConversationMessageFileMappingTable,
  conversationMessageTable,
  fileTable,
} from '../schema';
import type { InsertConversationMessageModel } from '../types';
import {
  dbDeleteRegeneratedConversationMessage,
  dbGetRecentOwnedConversationImages,
  dbInsertChatContent,
  dbInsertChatContentBatch,
  dbInsertGeneratedImageFile,
} from './chat';

function createMessage(overrides: Partial<InsertConversationMessageModel> = {}) {
  return {
    id: 'msg-1',
    content: 'hello',
    conversationId: 'conv-1',
    modelName: 'model-1',
    userId: 'user-1',
    role: 'assistant',
    orderNumber: 1,
    ...overrides,
  } as InsertConversationMessageModel;
}

describe('chat db functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('soft deletes regenerated messages', async () => {
    const whereMock = vi.fn().mockResolvedValue(undefined);
    const setMock = vi.fn().mockReturnValue({ where: whereMock });
    mocks.update.mockReturnValue({ set: setMock });

    await dbDeleteRegeneratedConversationMessage({
      conversationId: 'conv-1',
      orderNumber: 5,
    });

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({
        content: ' ',
        deletedAt: expect.any(Date),
      }),
    );
    expect(whereMock).toHaveBeenCalledTimes(1);
  });

  it('logs conflicts for single inserts that were skipped', async () => {
    const message = createMessage();
    const returningMock = vi.fn().mockResolvedValue([]);
    const onConflictDoNothingMock = vi.fn().mockReturnValue({ returning: returningMock });
    const valuesMock = vi.fn().mockReturnValue({ onConflictDoNothing: onConflictDoNothingMock });

    mocks.insert.mockReturnValue({ values: valuesMock });

    const result = await dbInsertChatContent(message);

    expect(result).toBeUndefined();
    expect(mocks.logError).toHaveBeenCalledWith(
      'Skipped conversation message insert due to conflict.',
      undefined,
      {
        conversationId: 'conv-1',
        messageId: 'msg-1',
        orderNumber: 1,
        role: 'assistant',
        userId: 'user-1',
      },
    );
  });

  it('logs skipped messages for batch insert conflicts', async () => {
    const firstMessage = createMessage({ id: 'msg-1', orderNumber: 1 });
    const secondMessage = createMessage({ id: 'msg-2', orderNumber: 2 });
    const returningMock = vi
      .fn()
      .mockResolvedValue([{ id: 'msg-1', conversationId: 'conv-1', orderNumber: 1 }]);
    const onConflictDoNothingMock = vi.fn().mockReturnValue({ returning: returningMock });
    const valuesMock = vi.fn().mockReturnValue({ onConflictDoNothing: onConflictDoNothingMock });

    mocks.insert.mockReturnValue({ values: valuesMock });

    await dbInsertChatContentBatch([firstMessage, secondMessage]);

    expect(mocks.logError).toHaveBeenCalledWith(
      'Skipped conversation message batch inserts due to conflict.',
      undefined,
      {
        totalSkipped: 1,
        skippedMessages: [
          {
            conversationId: 'conv-1',
            messageId: 'msg-2',
            orderNumber: 2,
            role: 'assistant',
            userId: 'user-1',
          },
        ],
      },
    );
  });
});

describe('conversation message order number uniqueness', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('skips and logs a duplicate order number conflict for dbInsertChatContent', async () => {
    const firstMessage = createMessage({ id: 'msg-1', conversationId: 'conv-1', orderNumber: 3 });
    const duplicateMessage = createMessage({
      id: 'msg-2',
      conversationId: 'conv-1',
      orderNumber: 3,
    });

    const returningMock = vi
      .fn()
      .mockResolvedValueOnce([{ id: 'msg-1' }])
      .mockResolvedValueOnce([]);
    const onConflictDoNothingMock = vi.fn().mockReturnValue({ returning: returningMock });
    const valuesMock = vi.fn().mockReturnValue({ onConflictDoNothing: onConflictDoNothingMock });
    mocks.insert.mockReturnValue({ values: valuesMock });

    const firstInsert = await dbInsertChatContent(firstMessage);
    const secondInsert = await dbInsertChatContent(duplicateMessage);

    expect(firstInsert).toEqual({ id: 'msg-1' });
    expect(secondInsert).toBeUndefined();
    expect(mocks.logError).toHaveBeenCalledWith(
      'Skipped conversation message insert due to conflict.',
      undefined,
      {
        conversationId: 'conv-1',
        messageId: 'msg-2',
        orderNumber: 3,
        role: 'assistant',
        userId: 'user-1',
      },
    );
  });

  it('skips and logs duplicate order number conflicts for dbInsertChatContentBatch', async () => {
    const firstMessage = createMessage({ id: 'msg-1', conversationId: 'conv-1', orderNumber: 7 });
    const duplicateMessage = createMessage({
      id: 'msg-2',
      conversationId: 'conv-1',
      orderNumber: 7,
    });

    const returningMock = vi
      .fn()
      .mockResolvedValue([{ id: 'msg-1', conversationId: 'conv-1', orderNumber: 7 }]);
    const onConflictDoNothingMock = vi.fn().mockReturnValue({ returning: returningMock });
    const valuesMock = vi.fn().mockReturnValue({ onConflictDoNothing: onConflictDoNothingMock });
    mocks.insert.mockReturnValue({ values: valuesMock });

    await dbInsertChatContentBatch([firstMessage, duplicateMessage]);

    expect(mocks.logError).toHaveBeenCalledWith(
      'Skipped conversation message batch inserts due to conflict.',
      undefined,
      {
        totalSkipped: 1,
        skippedMessages: [
          {
            conversationId: 'conv-1',
            messageId: 'msg-2',
            orderNumber: 7,
            role: 'assistant',
            userId: 'user-1',
          },
        ],
      },
    );
  });

  it('logs batch conflicts when messages lack explicit IDs', async () => {
    const messageWithId = createMessage({ id: 'msg-1', orderNumber: 1 });
    const messageWithoutId = createMessage({ id: undefined, orderNumber: 2 });
    const anotherWithoutId = createMessage({ id: undefined, orderNumber: 3 });

    const returningMock = vi
      .fn()
      .mockResolvedValue([{ id: 'msg-1', conversationId: 'conv-1', orderNumber: 1 }]);
    const onConflictDoNothingMock = vi.fn().mockReturnValue({ returning: returningMock });
    const valuesMock = vi.fn().mockReturnValue({ onConflictDoNothing: onConflictDoNothingMock });

    mocks.insert.mockReturnValue({ values: valuesMock });

    await dbInsertChatContentBatch([messageWithId, messageWithoutId, anotherWithoutId]);

    // Now can precisely identify skipped messages even without explicit IDs (via conversationId + orderNumber)
    expect(mocks.logError).toHaveBeenCalledWith(
      'Skipped conversation message batch inserts due to conflict.',
      undefined,
      {
        totalSkipped: 2,
        skippedMessages: [
          {
            conversationId: 'conv-1',
            messageId: undefined,
            orderNumber: 2,
            role: 'assistant',
            userId: 'user-1',
          },
          {
            conversationId: 'conv-1',
            messageId: undefined,
            orderNumber: 3,
            role: 'assistant',
            userId: 'user-1',
          },
        ],
      },
    );
  });
});

describe('generated image database operations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function mockTransaction(insertedIds: string[]) {
    const messageReturning = vi.fn().mockResolvedValue(insertedIds.map((id) => ({ id })));
    const messageConflict = vi.fn().mockReturnValue({ returning: messageReturning });
    const messageValues = vi.fn().mockReturnValue({ onConflictDoNothing: messageConflict });
    const fileValues = vi.fn().mockResolvedValue(undefined);
    const mappingValues = vi.fn().mockResolvedValue(undefined);
    const txInsert = vi
      .fn()
      .mockReturnValueOnce({ values: messageValues })
      .mockReturnValueOnce({ values: fileValues })
      .mockReturnValueOnce({ values: mappingValues });
    const transaction = vi.fn(async (callback: (tx: { insert: typeof txInsert }) => unknown) =>
      callback({ insert: txInsert }),
    );
    mocks.transaction.mockImplementation(transaction);

    return { fileValues, mappingValues, messageValues, messageConflict, txInsert };
  }

  const image = {
    fileId: 'file_generated_1',
    name: 'generated_image.png',
    size: 120,
    type: 'image/png',
    conversationMessageId: 'assistant-message',
  };

  it('inserts the assistant turn, generated file, and mapping atomically', async () => {
    const tx = mockTransaction(['user-message', 'assistant-message']);
    const messages = [
      createMessage({ id: 'user-message', role: 'user', conversationId: 'conv-1' }),
      createMessage({
        id: 'assistant-message',
        role: 'assistant',
        conversationId: 'conv-1',
        userId: 'user-1',
      }),
    ];

    await dbInsertGeneratedImageFile({ messages, image });

    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(tx.txInsert).toHaveBeenNthCalledWith(1, conversationMessageTable);
    expect(tx.messageValues).toHaveBeenCalledWith(messages);
    expect(tx.txInsert).toHaveBeenNthCalledWith(2, fileTable);
    expect(tx.fileValues).toHaveBeenCalledWith({
      id: image.fileId,
      name: image.name,
      size: image.size,
      type: image.type,
      userId: 'user-1',
    });
    expect(tx.txInsert).toHaveBeenNthCalledWith(3, ConversationMessageFileMappingTable);
    expect(tx.mappingValues).toHaveBeenCalledWith({
      conversationId: 'conv-1',
      conversationMessageId: image.conversationMessageId,
      fileId: image.fileId,
    });
  });

  it('rejects empty or mixed-conversation message batches before inserting', async () => {
    mockTransaction([]);

    await expect(dbInsertGeneratedImageFile({ messages: [], image })).rejects.toThrow(
      'Generated image assistant batch must share a conversation and user',
    );
    await expect(
      dbInsertGeneratedImageFile({
        messages: [
          createMessage({ conversationId: 'conv-1' }),
          createMessage({ id: 'message-2', conversationId: 'conv-2' }),
        ],
        image,
      }),
    ).rejects.toThrow('Generated image assistant batch must share a conversation and user');
  });

  it('rejects a conflicting message insert without creating a file or mapping', async () => {
    const tx = mockTransaction(['user-message']);
    const messages = [
      createMessage({ id: 'user-message' }),
      createMessage({ id: 'assistant-message', orderNumber: 2 }),
    ];

    await expect(dbInsertGeneratedImageFile({ messages, image })).rejects.toThrow(
      'Generated image assistant message batch insert conflicted',
    );
    expect(tx.txInsert).toHaveBeenCalledOnce();
  });

  it('rejects if the generated image message is not part of the inserted batch', async () => {
    const tx = mockTransaction(['user-message', 'other-assistant']);
    const messages = [
      createMessage({ id: 'user-message' }),
      createMessage({ id: 'other-assistant' }),
    ];

    await expect(dbInsertGeneratedImageFile({ messages, image })).rejects.toThrow(
      'Generated image attachment message was not inserted',
    );
    expect(tx.txInsert).toHaveBeenCalledOnce();
  });

  it('returns recent unique image files while excluding non-images', async () => {
    const newestImage = { id: 'newest', type: 'image/png' };
    const rows = [
      { file: newestImage, orderNumber: 5 },
      { file: newestImage, orderNumber: 4 },
      { file: { id: 'document', type: 'application/pdf' }, orderNumber: 3 },
      { file: { id: 'older-image', type: 'jpg' }, orderNumber: 2 },
      { file: { id: 'unused', type: 'webp' }, orderNumber: 1 },
    ];
    const orderBy = vi.fn().mockResolvedValue(rows);
    const query = {
      from: vi.fn(),
      innerJoin: vi.fn(),
      where: vi.fn(),
      orderBy,
    };
    query.from.mockReturnValue(query);
    query.innerJoin.mockReturnValue(query);
    query.where.mockReturnValue(query);
    mocks.select.mockReturnValue(query);

    await expect(
      dbGetRecentOwnedConversationImages({ conversationId: 'conv-1', userId: 'user-1', limit: 2 }),
    ).resolves.toEqual([newestImage, { id: 'older-image', type: 'jpg' }]);
    expect(query.innerJoin).toHaveBeenCalledTimes(3);
    expect(query.orderBy).toHaveBeenCalledOnce();
  });
});
