import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ dbGetConversationAndMessagesMock: vi.fn() }));

vi.mock('@shared/db/functions/chat', () => ({
  dbGetConversationAndMessages: mocks.dbGetConversationAndMessagesMock,
}));

import { getConversationDocument } from './conversation-document-service';

const request = { userId: 'user-1', conversationId: 'conversation-1', toolCallId: 'call-1' };

const messages = [
  {
    role: 'assistant',
    content: '',
    toolCalls: [
      {
        id: 'call-1',
        name: 'generate_document',
        arguments: JSON.stringify({ format: 'pdf', title: 'Titel', content: '# Hallo' }),
      },
    ],
    toolCallId: null,
  },
  {
    role: 'tool',
    content: JSON.stringify({ status: 'created', fileName: 'Titel.pdf' }),
    toolCalls: null,
    toolCallId: 'call-1',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getConversationDocument', () => {
  it('returns the document of a successful generate_document call of the user', async () => {
    mocks.dbGetConversationAndMessagesMock.mockResolvedValue({ conversation: {}, messages });

    await expect(getConversationDocument(request)).resolves.toEqual({
      markdown: '# Hallo',
      title: 'Titel',
    });
    expect(mocks.dbGetConversationAndMessagesMock).toHaveBeenCalledWith({
      conversationId: 'conversation-1',
      userId: 'user-1',
    });
  });

  it('rejects a conversation that is missing or belongs to another user', async () => {
    mocks.dbGetConversationAndMessagesMock.mockResolvedValue(undefined);

    await expect(getConversationDocument(request)).rejects.toThrow(
      'Document does not belong to this conversation',
    );
  });

  it('rejects an unknown tool call id', async () => {
    mocks.dbGetConversationAndMessagesMock.mockResolvedValue({ conversation: {}, messages });

    await expect(getConversationDocument({ ...request, toolCallId: 'call-2' })).rejects.toThrow(
      'Document does not belong to this conversation',
    );
  });
});
