import { getDocumentAttachmentReference } from '@shared/document-generation/document-images';

import type { ConversationDownloadFile } from '@/components/chat/conversation-download-context';
import { isGeneratedImageFile } from '@/utils/files/generated-image-references';
import { isImageFile } from '@/utils/files/generic';

export const PARAGRAPH_SPACER = '\u200B';

// encodeURI leaves parentheses untouched, but an unescaped ')' can end a Markdown image destination early.
function encodeMarkdownImageDestination(value: string) {
  return encodeURI(value).replaceAll('(', '%28').replaceAll(')', '%29');
}

export type ConversationExportMessage = {
  id: string;
  role: string;
  content: string;
  images: Array<{ alt: string; url: string }>;
};

export type ConversationExport = {
  markdownBlocks: Array<{ markdown: string }>;
};

export function defaultConversationImageUrl(file: ConversationDownloadFile) {
  return `/api/files/${file.id}/scaled-image?width=200&height=320`;
}

// Generated images are already placed in the answer's content and must not be appended again.
export function isImageInContent(file: ConversationDownloadFile, content: string) {
  return content.includes(getDocumentAttachmentReference(file.id));
}

export function createConversationExportMessages({
  messages,
  fileMapping,
  imageUrl = defaultConversationImageUrl,
}: {
  messages: Array<
    Pick<ConversationExportMessage, 'id' | 'role' | 'content'> & { createdAt?: Date }
  >;
  fileMapping: ReadonlyMap<string, ConversationDownloadFile[]>;
  imageUrl?: (file: ConversationDownloadFile) => string;
}): ConversationExportMessage[] {
  return messages.map(({ id, role, content }) => ({
    id,
    role,
    content,
    images: (fileMapping.get(id) ?? [])
      .filter(
        (file) =>
          isImageFile(file.name) && !isGeneratedImageFile(file) && !isImageInContent(file, content),
      )
      .map((file) => ({
        alt: file.name,
        url: imageUrl(file),
      })),
  }));
}

export function formatConversationExport({
  messages,
  createdAt,
  modelName,
  conversationTitle,
}: {
  messages: ConversationExportMessage[];
  createdAt: string;
  modelName: string;
  conversationTitle?: string;
}): ConversationExport {
  const formattedDate = new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Berlin',
  }).format(new Date(createdAt));
  const markdownBlocks: ConversationExport['markdownBlocks'] = [];

  if (conversationTitle !== undefined) {
    markdownBlocks.push({ markdown: `# Konversation: ${conversationTitle}` });
  }
  markdownBlocks.push({ markdown: `Erstellt am: ${formattedDate}` });

  for (const { role, content, images } of messages) {
    markdownBlocks.push({ markdown: PARAGRAPH_SPACER });
    const messageHeading = role === 'user' ? 'Nutzer/in' : 'AIS.chat';
    markdownBlocks.push({ markdown: `### ${messageHeading}:` }, { markdown: content });
    markdownBlocks.push(
      ...images.map(({ alt, url }) => ({
        markdown: `![${alt}](${encodeMarkdownImageDestination(url)})`,
      })),
    );
  }

  markdownBlocks.push(
    { markdown: PARAGRAPH_SPACER },
    { markdown: PARAGRAPH_SPACER },
    { markdown: `#### Generiert von AIS.chat unter Nutzung von ${modelName}` },
  );

  return { markdownBlocks };
}
