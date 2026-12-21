import {
  DOCUMENT_IMAGE_SIZE,
  type GeneratedDocumentFormat,
  PPTX_IMAGE_SIZE,
} from '@shared/document-generation/constants';
import type { DocumentImageSource } from '@shared/document-generation/document-images';

import { getImageUrlAtSize } from '@/utils/files/scaled-image';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';
import type { ConversationImages } from '@/utils/images/conversation-images';

export function createDocumentImageReferences(
  images: ConversationImages,
  format: GeneratedDocumentFormat,
  hiddenBadgeFileIds?: ReadonlySet<string>,
) {
  const size = format === 'pptx' ? PPTX_IMAGE_SIZE : DOCUMENT_IMAGE_SIZE;
  const references = new Map<string, DocumentImageSource>();
  for (const [reference, { id, generated, localUrl }] of images) {
    // Stamp the largest preview before the renderer resizes the fixed-pixel badge.
    references.set(
      reference,
      generated && !hiddenBadgeFileIds?.has(id)
        ? () => bakeAiBadge(getImageUrlAtSize(id, localUrl))
        : getImageUrlAtSize(id, localUrl, size),
    );
  }
  return references;
}
