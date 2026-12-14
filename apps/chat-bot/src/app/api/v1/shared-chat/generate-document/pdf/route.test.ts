import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@shared/document-generation/pdf/pdf-renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/document-generation/pdf/pdf-renderer')>()),
  generatePdfFromMarkdown: vi.fn(),
}));
vi.mock('@/app/api/shared-chat/shared-chat-get-entity', () => ({ getSharedChatEntity: vi.fn() }));
vi.mock('@shared/db/functions/shared-chat-conversation', () => ({
  dbGetSharedChatConversation: vi.fn(),
  dbGetSharedChatConversationToolCalls: vi.fn(),
}));

import {
  dbGetSharedChatConversation,
  dbGetSharedChatConversationToolCalls,
} from '@shared/db/functions/shared-chat-conversation';
import { generatePdfFromMarkdown } from '@shared/document-generation/pdf/pdf-renderer';

import { getSharedChatEntity } from '@/app/api/shared-chat/shared-chat-get-entity';

import { POST } from './route';

const sharedChat = {
  inviteCode: 'invite',
  entityType: 'character',
  entityId: 'character-1',
  sharedSessionId: 'session-1',
};
const validBody = { ...sharedChat, toolCallId: 'call-1', images: [] };

const activeEntity = {
  id: 'character-1',
  isDeleted: false,
  suspended: false,
  expiredAt: new Date('2099-01-01'),
  manuallyStoppedAt: null,
};

function buildRequest(body: unknown) {
  return new Request('https://example.com/api/v1/shared-chat/generate-document/pdf', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

function generateDocumentCall(
  content: string,
  id = 'call-1',
  name = 'generate_document',
  format = 'pdf',
) {
  return { id, name, arguments: JSON.stringify({ format, title: 'Titel', content }) };
}

describe('POST /api/v1/shared-chat/generate-document/pdf', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSharedChatEntity).mockResolvedValue(activeEntity as never);
    vi.mocked(dbGetSharedChatConversation).mockResolvedValue({ id: 'session-1' } as never);
    vi.mocked(dbGetSharedChatConversationToolCalls).mockResolvedValue([
      generateDocumentCall('# Hallo'),
    ]);
    vi.mocked(generatePdfFromMarkdown).mockResolvedValue(Buffer.from('%PDF-test'));
  });

  it('renders the stored document and returns the PDF', async () => {
    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(await response.text()).toBe('%PDF-test');
    expect(dbGetSharedChatConversation).toHaveBeenCalledWith({
      conversationId: 'session-1',
      inviteCode: 'invite',
      entityType: 'character',
      entityId: 'character-1',
    });
    expect(dbGetSharedChatConversationToolCalls).toHaveBeenCalledWith({
      conversationId: 'session-1',
      toolCallId: 'call-1',
    });
    expect(generatePdfFromMarkdown).toHaveBeenCalledWith({
      markdown: '# Hallo',
      title: 'Titel',
      images: [],
      plots: [],
    });
  });

  it('uses the schema-normalized content', async () => {
    vi.mocked(dbGetSharedChatConversationToolCalls).mockResolvedValue([
      generateDocumentCall('  # Hallo  '),
    ]);

    await POST(buildRequest(validBody));

    expect(generatePdfFromMarkdown).toHaveBeenCalledWith(
      expect.objectContaining({ markdown: '# Hallo' }),
    );
  });

  it('rejects invalid input with 400', async () => {
    const response = await POST(buildRequest({ ...validBody, inviteCode: '' }));

    expect(response.status).toBe(400);
    expect(getSharedChatEntity).not.toHaveBeenCalled();
    expect(generatePdfFromMarkdown).not.toHaveBeenCalled();
  });

  it.each([
    ['no matching message', undefined],
    ['an unknown tool call id', [generateDocumentCall('# Hallo', 'call-2')]],
    ['another tool', [generateDocumentCall('# Hallo', 'call-1', 'web_search')]],
    [
      'invalid tool call arguments',
      [{ id: 'call-1', name: 'generate_document', arguments: 'not json' }],
    ],
  ])('answers 403 for %s', async (_name, toolCalls) => {
    vi.mocked(dbGetSharedChatConversationToolCalls).mockResolvedValue(toolCalls);

    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(403);
    expect(generatePdfFromMarkdown).not.toHaveBeenCalled();
  });

  it('answers 400 for another format', async () => {
    vi.mocked(dbGetSharedChatConversationToolCalls).mockResolvedValue([
      generateDocumentCall('# Hallo', 'call-1', 'generate_document', 'docx'),
    ]);

    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(400);
    expect(generatePdfFromMarkdown).not.toHaveBeenCalled();
  });

  it('answers 403 when the session does not belong to the shared chat', async () => {
    vi.mocked(dbGetSharedChatConversation).mockResolvedValue(undefined);

    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(403);
    expect(dbGetSharedChatConversationToolCalls).not.toHaveBeenCalled();
    expect(generatePdfFromMarkdown).not.toHaveBeenCalled();
  });

  it('does not read the conversation of a deleted shared chat', async () => {
    vi.mocked(getSharedChatEntity).mockResolvedValue({ ...activeEntity, isDeleted: true } as never);

    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(403);
    expect(dbGetSharedChatConversation).not.toHaveBeenCalled();
    expect(generatePdfFromMarkdown).not.toHaveBeenCalled();
  });
});
