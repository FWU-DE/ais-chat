import {
  arrayBufferToBase64,
  type DocumentImageReferences,
  getDocumentAttachmentReference,
} from '@shared/document-generation/document-images';

import aiBadge from '@/assets/ai-badge.png';
import type { ConversationDownloadFile } from '@/components/chat/conversation-download-context';
import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

import { isImageFile } from './generic';

function blobToDataUrl(blob: Blob) {
  return blob
    .arrayBuffer()
    .then((buffer) => `data:${blob.type};base64,${arrayBufferToBase64(buffer)}`);
}

export function isGeneratedImageFile(file: ConversationDownloadFile) {
  return file.metadata?.generatedImage === true;
}

export async function bakeGeneratedImageDataUrl(url: string, size: number) {
  const source = new URL(url, window.location.href);
  source.searchParams.set('width', String(size));
  source.searchParams.set('height', String(size));
  const blob = await bakeAiBadge(source.toString(), aiBadge.src);
  return blobToDataUrl(blob);
}

// Maps each generated image of the messages to its baked data URL, so the Word export embeds it with the AI marker.
export async function createGeneratedImageReferences({
  messages,
  fileMapping,
  imageUrl,
}: {
  messages: Array<{ id: string }>;
  fileMapping: ReadonlyMap<string, ConversationDownloadFile[]>;
  imageUrl: (file: ConversationDownloadFile) => string;
}): Promise<DocumentImageReferences> {
  const generatedFiles = messages.flatMap(({ id }) =>
    (fileMapping.get(id) ?? []).filter(
      (file) => isImageFile(file.name) && isGeneratedImageFile(file),
    ),
  );

  const entries = await Promise.all(
    generatedFiles.map(
      async (file) =>
        [
          getDocumentAttachmentReference(file.id),
          await bakeGeneratedImageDataUrl(imageUrl(file), MAX_SCALED_IMAGE_DIMENSION),
        ] as const,
    ),
  );

  return new Map(entries);
}
