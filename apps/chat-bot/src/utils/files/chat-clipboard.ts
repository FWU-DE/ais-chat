import aiBadge from '@/assets/ai-badge.png';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

import { arrayBufferToBase64 } from './document-images';

const GENERATED_IMAGE_SELECTOR = 'img[data-chat-generated-image]';
const GENERATED_IMAGE_SOURCE_PATTERN =
  /^\/api\/files\/file_generated_[A-Za-z0-9_-]+\/scaled-image\?/;

async function loadGeneratedImage(image: HTMLImageElement): Promise<Blob> {
  const source = image.dataset.chatGeneratedImageSource ?? image.getAttribute('src');
  if (!source || !GENERATED_IMAGE_SOURCE_PATTERN.test(source)) {
    throw new Error('Missing generated image source');
  }

  const response = await fetch(source);
  if (!response.ok) {
    throw new Error(`Failed to load the generated image: ${response.status}`);
  }
  const blob = await response.blob();
  if (blob.type !== 'image/png') {
    throw new Error('Expected a PNG for clipboard copy');
  }
  if (image.dataset.chatGeneratedImageBadge === 'true') {
    const sourceBlobUrl = URL.createObjectURL(blob);
    try {
      return await bakeAiBadge(sourceBlobUrl, aiBadge.src);
    } finally {
      URL.revokeObjectURL(sourceBlobUrl);
    }
  }
  return blob;
}

export async function getChatReplyHtml(content: HTMLElement): Promise<string> {
  const clone = content.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('[data-copy-exclude], button, iframe, img:not([data-chat-generated-image])')
    .forEach((element) => element.remove());

  await Promise.all(
    Array.from(
      clone.querySelectorAll<HTMLImageElement>(GENERATED_IMAGE_SELECTOR),
      async (image) => {
        const data = arrayBufferToBase64(await (await loadGeneratedImage(image)).arrayBuffer());
        image.src = `data:image/png;base64,${data}`;
        image.removeAttribute('data-chat-generated-image');
        image.removeAttribute('data-chat-generated-image-source');
        image.removeAttribute('data-chat-generated-image-badge');
      },
    ),
  );

  clone
    .querySelectorAll<HTMLInputElement>('.task-list-item > input[type="checkbox"]')
    .forEach((checkbox) => {
      checkbox.replaceWith(clone.ownerDocument.createTextNode(checkbox.checked ? '☑' : '☐'));
    });
  clone.querySelectorAll('input').forEach((element) => element.remove());

  // The paste target does not have the chat's Tailwind styles.
  clone.querySelectorAll<HTMLParagraphElement>('p.whitespace-pre-wrap').forEach((paragraph) => {
    paragraph.style.whiteSpace = 'pre-wrap';
  });

  return clone.innerHTML;
}

export async function copyChatReplyImageOnly(content: HTMLElement): Promise<void> {
  const image = content.querySelector<HTMLImageElement>(GENERATED_IMAGE_SELECTOR);
  if (!image) {
    throw new Error('No rendered generated image to copy');
  }
  // Pass the blob as a promise so write() starts within the click's user activation.
  const blobPromise = loadGeneratedImage(image);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
}
