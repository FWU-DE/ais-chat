import {
  type DocumentImageReferences,
  getDocumentAttachmentReference,
} from '@shared/document-generation/document-images';

import type { ConversationDownloadFile } from '@/components/chat/conversation-download-context';
import type { ChatMessage } from '@/types/chat';
import { getScaledImageUrl } from '@/utils/files/scaled-image';
import { type ConversationImages, getConversationImages } from '@/utils/images/conversation-images';

import { createDocumentImageReferences } from '../document-image-references';

export const PARAGRAPH_SPACER = '\u200B';

// encodeURI leaves parentheses untouched, but an unescaped ')' can end a Markdown image destination early.
function encodeMarkdownImageDestination(value: string) {
  return encodeURI(value).replaceAll('(', '%28').replaceAll(')', '%29');
}

export type ConversationExport = {
  /** Highlighted blocks are rendered on a colored background. */
  markdownBlocks: Array<{
    markdown: string;
    highlighted?: boolean;
    imageReferences?: DocumentImageReferences;
  }>;
};

export type ConversationExportExercise = {
  title: string;
  description: string;
};

export function formatConversationExport({
  messages,
  fileMapping,
  imageUrl,
  images = getConversationImages({ messages, fileMapping, imageUrl }),
  hiddenBadgeFileIds,
  createdAt,
  modelName,
  conversationTitle,
  exercise,
}: {
  messages: Pick<ChatMessage, 'id' | 'role' | 'content' | 'activitySteps'>[];
  fileMapping?: ReadonlyMap<string, readonly ConversationDownloadFile[]>;
  imageUrl?: (file: ConversationDownloadFile) => string;
  images?: ConversationImages;
  hiddenBadgeFileIds?: ReadonlySet<string>;
  createdAt: string;
  modelName: string;
  conversationTitle?: string;
  exercise?: ConversationExportExercise;
}): ConversationExport {
  const formattedDate = new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Berlin',
  }).format(new Date(createdAt));
  const markdownBlocks: ConversationExport['markdownBlocks'] = [];
  const imageReferences = createDocumentImageReferences(images, 'docx', hiddenBadgeFileIds);

  if (conversationTitle !== undefined) {
    markdownBlocks.push({ markdown: `# Konversation: ${conversationTitle}` });
  }
  markdownBlocks.push({ markdown: `Erstellt am: ${formattedDate}` });

  if (exercise !== undefined && exercise.description.trim() !== '') {
    markdownBlocks.push(
      { markdown: PARAGRAPH_SPACER },
      {
        markdown: `**${exercise.title}**\n\n${exercise.description}`,
        highlighted: true,
      },
    );
  }

  for (const { id, role, content } of messages) {
    markdownBlocks.push({ markdown: PARAGRAPH_SPACER });
    const messageHeading = role === 'user' ? 'Nutzer/in' : 'AIS.chat';
    markdownBlocks.push(
      { markdown: `### ${messageHeading}:` },
      role === 'assistant' ? { markdown: content, imageReferences } : { markdown: content },
    );
    if (role !== 'user') continue;
    for (const file of fileMapping?.get(id) ?? []) {
      const image = images.get(getDocumentAttachmentReference(file.id));
      if (!image) continue;
      const destination = encodeMarkdownImageDestination(
        image.localUrl ?? getScaledImageUrl(file.id, 200, 320),
      );
      markdownBlocks.push({ markdown: `![${file.name}](${destination})` });
    }
  }

  markdownBlocks.push(
    { markdown: PARAGRAPH_SPACER },
    { markdown: PARAGRAPH_SPACER },
    { markdown: `#### Generiert von AIS.chat unter Nutzung von ${modelName}` },
  );

  return { markdownBlocks };
}
