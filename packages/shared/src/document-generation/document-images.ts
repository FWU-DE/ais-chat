import { canvasToBlob, drawImageToCanvas } from '@shared/utils/canvas';
import type { Nodes, Root } from 'mdast';
import { SKIP, visit } from 'unist-util-visit';

import { DOCUMENT_IMAGE_SIZE } from './constants';

/** A URL is fetched as-is. A loader adds the AI marker when the image is referenced. */
export type DocumentImageSource = string | (() => Promise<Blob>);
export type DocumentImageReferences = ReadonlyMap<string, DocumentImageSource>;

export function getMarkdownDefinitions(root: Root): ReadonlyMap<string, string> {
  const definitions = new Map<string, string>();
  visit(root, 'definition', (node) => {
    // CommonMark uses the first definition when a label appears more than once.
    if (!definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
  });
  return definitions;
}

export function getMarkdownImageUrl(node: Nodes, definitions: ReadonlyMap<string, string>) {
  if (node.type === 'image') return node.url;
  if (node.type === 'imageReference') return definitions.get(node.identifier);
}

// Get all image targets used in the Markdown, so only those uploads are loaded.
export function getReferencedImageSources(root: Root, definitions = getMarkdownDefinitions(root)) {
  const sources = new Set<string>();
  visit(root, (node) => {
    const url = getMarkdownImageUrl(node, definitions);
    if (url !== undefined) sources.add(url);
  });
  return sources;
}

export function getDocumentAttachmentReference(fileId: string) {
  return `attachment://${encodeURIComponent(fileId)}`;
}

/** Scope Markdown labels to this block and collect its allowed attachments before merging blocks. */
export function prepareDocumentBlock(
  root: Root,
  {
    blockIndex,
    allowedImages,
    documentImages,
  }: {
    blockIndex: number;
    allowedImages?: DocumentImageReferences;
    documentImages: Map<string, DocumentImageSource>;
  },
) {
  const definitions = getMarkdownDefinitions(root);
  visit(root, (node, childIndex, parent) => {
    const url = getMarkdownImageUrl(node, definitions);
    if (url?.startsWith('attachment://') && parent && childIndex !== undefined) {
      const source = allowedImages?.get(url);
      if (source === undefined) {
        parent.children.splice(childIndex, 1);
        return [SKIP, childIndex];
      }
      documentImages.set(url, source);
    }

    if (
      node.type === 'definition' ||
      node.type === 'imageReference' ||
      node.type === 'linkReference'
    ) {
      node.identifier = `${blockIndex}-${node.identifier}`;
    }
  });
}

export function arrayBufferToBase64(data: ArrayBuffer) {
  const bytes = new Uint8Array(data);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export type LoadedDocumentImage = {
  data: ArrayBuffer;
  mimeType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
};

export async function fetchImageBlob(url: string) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load image: ${response.status}`);
  }
  return response.blob();
}

// Scales images down to the page width and converts formats the document libraries can't embed.
export async function loadDocumentImage(
  source: DocumentImageSource,
  maxSize = DOCUMENT_IMAGE_SIZE,
): Promise<LoadedDocumentImage> {
  const blob = await (typeof source === 'string' ? fetchImageBlob(source) : source());
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  const scale = Math.min(1, maxSize / width, maxSize / height);
  if (scale === 1 && (blob.type === 'image/png' || blob.type === 'image/jpeg')) {
    bitmap.close();
    return { data: await blob.arrayBuffer(), mimeType: blob.type, width, height };
  }

  let canvas: HTMLCanvasElement;
  try {
    canvas = drawImageToCanvas(
      bitmap,
      Math.round(width * scale),
      Math.round(height * scale),
    ).canvas;
  } finally {
    bitmap.close();
  }
  const png = await canvasToBlob(canvas);
  return {
    data: await png.arrayBuffer(),
    mimeType: 'image/png',
    width: canvas.width,
    height: canvas.height,
  };
}
