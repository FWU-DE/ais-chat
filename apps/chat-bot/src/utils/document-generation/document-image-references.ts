import {
  DOCUMENT_IMAGE_SIZE,
  type GeneratedDocumentFormat,
  PPTX_IMAGE_SIZE,
} from '@shared/document-generation/constants';
import type { DocumentImageSource } from '@shared/document-generation/document-images';

import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';
import { getScaledImageUrl } from '@/utils/files/scaled-image';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';
import type { ConversationImages } from '@/utils/images/conversation-images';

// Keep shared-chat access parameters intact. Local blob previews already contain the image.
function getExportImageUrl(fileId: string, url: string | undefined, size: number) {
  if (!url) return getScaledImageUrl(fileId, size);
  if (!url.startsWith('/')) return url;
  const source = new URL(url, window.location.origin);
  source.searchParams.set('width', String(size));
  source.searchParams.set('height', String(size));
  return source.pathname + source.search;
}

export function createDocumentImageReferences(
  images: ConversationImages,
  format: GeneratedDocumentFormat,
) {
  const size = format === 'pptx' ? PPTX_IMAGE_SIZE : DOCUMENT_IMAGE_SIZE;
  const references = new Map<string, DocumentImageSource>();
  for (const [reference, { id, generated, localUrl }] of images) {
    // Stamp the largest preview before the renderer resizes the fixed-pixel badge.
    references.set(
      reference,
      generated
        ? () => bakeAiBadge(getExportImageUrl(id, localUrl, MAX_SCALED_IMAGE_DIMENSION))
        : getExportImageUrl(id, localUrl, size),
    );
  }
  return references;
}
