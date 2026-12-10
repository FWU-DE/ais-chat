import aiBadge from '@/assets/ai-badge.png';
import type { ConversationDownloadFile } from '@/components/chat/conversation-download-context';
import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

import { isImageInContent } from './conversation-export';
import {
  arrayBufferToBase64,
  type DocumentImageReferences,
  getDocumentAttachmentReference,
} from './document-images';
import { isImageFile } from './generic';

function blobToDataUrl(blob: Blob) {
  return blob
    .arrayBuffer()
    .then((buffer) => `data:${blob.type};base64,${arrayBufferToBase64(buffer)}`);
}

// Maps each generated image of the messages to its baked data URL, so the Word export embeds it with the AI marker.
export async function createGeneratedImageReferences({
  messages,
  fileMapping,
  imageUrl,
}: {
  messages: Array<{ id: string; content: string }>;
  fileMapping: ReadonlyMap<string, ConversationDownloadFile[]>;
  imageUrl: (file: ConversationDownloadFile) => string;
}): Promise<DocumentImageReferences> {
  const generatedFiles = messages.flatMap(({ id, content }) =>
    (fileMapping.get(id) ?? []).filter(
      (file) => isImageFile(file.name) && isImageInContent(file, content),
    ),
  );

  const entries = await Promise.all(
    generatedFiles.map(async (file) => {
      const source = new URL(imageUrl(file), window.location.href);
      source.searchParams.set('width', String(MAX_SCALED_IMAGE_DIMENSION));
      source.searchParams.set('height', String(MAX_SCALED_IMAGE_DIMENSION));
      const blob = await bakeAiBadge(source.toString(), aiBadge.src);
      return [getDocumentAttachmentReference(file.id), await blobToDataUrl(blob)] as const;
    }),
  );

  return new Map(entries);
}
