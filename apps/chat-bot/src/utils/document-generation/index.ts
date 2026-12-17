import type { GeneratedDocumentFormat } from '@shared/document-generation/constants';
import type { DocumentImageReferences } from '@shared/document-generation/document-images';

import { formatConversationExport } from './conversation-export/conversation-export';

export type SharedChatDocumentContext = {
  inviteCode: string;
  entityType: 'character' | 'learningScenario';
  entityId: string;
  sharedSessionId: string;
};

export type DocumentSource = { conversationId: string } | SharedChatDocumentContext;

// The server renders the PDF from the stored generate_document call with this id.
export type PdfDocumentReference = DocumentSource & { toolCallId: string };

export async function createConversationDocxBlob(
  options: Parameters<typeof formatConversationExport>[0],
): Promise<Blob> {
  const { markdownToDocxBlob } = await import('./docx/docx-builder');
  return markdownToDocxBlob(formatConversationExport(options));
}

export async function createGeneratedDocumentBlob(
  content: string,
  format: GeneratedDocumentFormat,
  imageReferences: DocumentImageReferences | undefined,
  { title, pdfDocument }: { title?: string; pdfDocument: PdfDocumentReference },
): Promise<Blob> {
  // Loaded on demand so the document libraries are not part of every chat page.
  if (format === 'pdf') {
    const { markdownToPdfBlob } = await import('./pdf/pdf-builder');
    return markdownToPdfBlob(content, pdfDocument, imageReferences);
  }

  if (format === 'html') {
    const { htmlToBlob } = await import('@shared/document-generation/html/html-builder');
    return htmlToBlob(content, imageReferences);
  }

  if (format === 'pptx') {
    const { markdownToPptxBlob } = await import('./pptx/pptx-builder');
    return markdownToPptxBlob(content, imageReferences, title);
  }

  const { markdownToDocxBlob } = await import('./docx/docx-builder');
  return markdownToDocxBlob({ markdownBlocks: [{ markdown: content, imageReferences }] });
}
