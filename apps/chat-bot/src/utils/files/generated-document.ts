import type { DocumentImageReferences } from './document-images';
import type { GeneratedDocumentFormat } from './generated-document-format';

export type SharedChatDocumentContext = {
  inviteCode: string;
  entityType: 'character' | 'learningScenario';
  entityId: string;
  sharedSessionId: string;
};

// The server renders the PDF from the stored generate_document call with this id.
export type SharedChatDocumentRequest = SharedChatDocumentContext & { toolCallId: string };

export async function createGeneratedDocumentBlob(
  content: string,
  format: GeneratedDocumentFormat,
  imageReferences?: DocumentImageReferences,
  { title, sharedChat }: { title?: string; sharedChat?: SharedChatDocumentRequest } = {},
): Promise<Blob> {
  // Loaded on demand so the document libraries are not part of every chat page.
  if (format === 'pdf') {
    const { markdownToPdfBlob } = await import('./markdown-pdf');
    return markdownToPdfBlob(content, imageReferences, title, sharedChat);
  }

  if (format === 'html') {
    const { htmlToBlob } = await import('./html-document');
    return htmlToBlob(content, imageReferences);
  }

  if (format === 'pptx') {
    const { markdownToPptxBlob } = await import('./pptx/markdown-pptx');
    return markdownToPptxBlob(content, imageReferences, title);
  }

  const { markdownToDocxBlob } = await import('./markdown-docx');
  return markdownToDocxBlob({ markdownBlocks: [{ markdown: content }] }, { imageReferences });
}
