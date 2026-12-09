import { ForbiddenError } from '@shared/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/auth/utils', () => ({ getUser: vi.fn() }));
vi.mock('@shared/db/functions/chat', () => ({ dbGetConversationToolCalls: vi.fn() }));
vi.mock('@shared/document-generation/pdf/pdf-renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/document-generation/pdf/pdf-renderer')>()),
  generatePdfFromMarkdown: vi.fn(),
}));

import { dbGetConversationToolCalls } from '@shared/db/functions/chat';
import { generatePdfFromMarkdown } from '@shared/document-generation/pdf/pdf-renderer';

import { getUser } from '@/auth/utils';

import { POST } from './route';

function buildRequest(body: unknown) {
  return new Request('https://example.com/api/generate-document/pdf', {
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

const validBody = {
  conversationId: '2f1b1f0e-6a7e-4a6c-9d57-0b1d4c2b3a10',
  toolCallId: 'call-1',
  images: [],
};

describe('POST /api/generate-document/pdf', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1' } as never);
    vi.mocked(dbGetConversationToolCalls).mockResolvedValue([generateDocumentCall('# Hallo')]);
    vi.mocked(generatePdfFromMarkdown).mockResolvedValue(Buffer.from('%PDF-test'));
  });

  it('returns the PDF of the stored document', async () => {
    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.text()).toBe('%PDF-test');
    expect(dbGetConversationToolCalls).toHaveBeenCalledWith({
      conversationId: validBody.conversationId,
      userId: 'user-1',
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
    vi.mocked(dbGetConversationToolCalls).mockResolvedValue([generateDocumentCall('  # Hallo  ')]);

    await POST(buildRequest(validBody));

    expect(generatePdfFromMarkdown).toHaveBeenCalledWith(
      expect.objectContaining({ markdown: '# Hallo' }),
    );
  });

  it('ignores Markdown sent by the client', async () => {
    await POST(buildRequest({ ...validBody, markdown: '# Fremd', title: 'Fremd' }));

    expect(generatePdfFromMarkdown).toHaveBeenCalledWith(
      expect.objectContaining({ markdown: '# Hallo', title: 'Titel' }),
    );
  });

  it('rejects invalid input with 400', async () => {
    const response = await POST(buildRequest({ ...validBody, conversationId: 'no-uuid' }));

    expect(response.status).toBe(400);
    expect(dbGetConversationToolCalls).not.toHaveBeenCalled();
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
    vi.mocked(dbGetConversationToolCalls).mockResolvedValue(toolCalls);

    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(403);
    expect(generatePdfFromMarkdown).not.toHaveBeenCalled();
  });

  it('answers 400 for another format', async () => {
    vi.mocked(dbGetConversationToolCalls).mockResolvedValue([
      generateDocumentCall('# Hallo', 'call-1', 'generate_document', 'docx'),
    ]);

    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(400);
    expect(generatePdfFromMarkdown).not.toHaveBeenCalled();
  });

  it('does not generate a PDF when the user is not allowed', async () => {
    vi.mocked(getUser).mockRejectedValue(new ForbiddenError());

    const response = await POST(buildRequest(validBody));

    expect(response.status).toBe(403);
    expect(dbGetConversationToolCalls).not.toHaveBeenCalled();
    expect(generatePdfFromMarkdown).not.toHaveBeenCalled();
  });
});
