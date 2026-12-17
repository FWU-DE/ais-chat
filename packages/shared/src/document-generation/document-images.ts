import type { Nodes, Root } from 'mdast';
import { visit } from 'unist-util-visit';

const MAX_DOCUMENT_IMAGE_SIZE = 240;

export type DocumentImageReferences = ReadonlyMap<string, string>;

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
export function getReferencedImageSources(root: Root) {
  const sources = new Set<string>();
  visit(root, 'image', (node) => {
    sources.add(node.url);
  });
  visit(root, 'definition', (node) => {
    sources.add(node.url);
  });
  return sources;
}

export function getDocumentAttachmentReference(fileId: string) {
  return `attachment://${encodeURIComponent(fileId)}`;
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
  url: string,
  maxSize = MAX_DOCUMENT_IMAGE_SIZE,
): Promise<LoadedDocumentImage> {
  const blob = await fetchImageBlob(url);
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxSize / bitmap.width, maxSize / bitmap.height);
  const mimeType = blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const isEmbeddable = blob.type === 'image/png' || blob.type === 'image/jpeg';

  if (scale === 1 && isEmbeddable) {
    const result: LoadedDocumentImage = {
      data: await blob.arrayBuffer(),
      mimeType,
      width: bitmap.width,
      height: bitmap.height,
    };
    bitmap.close();
    return result;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (context === null) {
    bitmap.close();
    throw new Error('Failed to create image canvas context');
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result === null ? reject(new Error('Failed to encode image')) : resolve(result)),
      'image/png',
    );
  });
  return {
    data: await png.arrayBuffer(),
    mimeType: 'image/png',
    width: canvas.width,
    height: canvas.height,
  };
}
