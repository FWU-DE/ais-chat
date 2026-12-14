import {
  arrayBufferToBase64,
  type DocumentImageReferences,
  getReferencedImageSources,
  loadDocumentImage,
} from '@shared/document-generation/document-images';
import type { Root } from 'mdast';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

import type { PdfDocumentReference } from '..';
import { MAX_PLOTS, renderDocumentPlots } from '../document-plots/render-document-plots';

// This is an endpoint instead of a server action, because the default limit of server actions
// is 1 MB, which is not enough for larger documents with images/plots.
export async function markdownToPdfBlob(
  markdown: string,
  pdfDocument: PdfDocumentReference,
  imageReferences: DocumentImageReferences = new Map(),
): Promise<Blob> {
  const root = unified().use(remarkParse).parse(markdown) as Root;
  const referencedSources = getReferencedImageSources(root);
  const images = await Promise.all(
    [...imageReferences.entries()]
      .filter(([source]) => referencedSources.has(source))
      .map(async ([source, url]) => {
        const loadedImage = await loadDocumentImage(url);
        return {
          source,
          mimeType: loadedImage.mimeType,
          data: arrayBufferToBase64(loadedImage.data),
        };
      }),
  );
  const plots = [...(await renderDocumentPlots(root, { maxPlots: MAX_PLOTS }))].map(
    ([code, image]) => ({
      code,
      data: arrayBufferToBase64(image.data),
    }),
  );
  const response = await fetch(
    'inviteCode' in pdfDocument
      ? '/api/v1/shared-chat/generate-document/pdf'
      : '/api/generate-document/pdf',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...pdfDocument, images, plots }),
    },
  );

  if (!response.ok) {
    throw new Error(`PDF generation failed: ${response.status}`);
  }
  return response.blob();
}
