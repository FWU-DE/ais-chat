import { arrayBufferToBase64 } from './document-images';

const GENERATED_IMAGE_SELECTOR = 'img[data-chat-generated-image]';

async function loadGeneratedImage(image: HTMLImageElement): Promise<Blob> {
  const source = image.getAttribute('src');
  if (!source || !/^\/api\/files\/file_generated_[A-Za-z0-9_-]+\/scaled-image\?/.test(source)) {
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
  return blob;
}

async function createRichReply(content: HTMLElement): Promise<Blob> {
  const clone = content.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('button, img:not([data-chat-generated-image])').forEach((node) => {
    node.remove();
  });

  await Promise.all(
    Array.from(
      clone.querySelectorAll<HTMLImageElement>(GENERATED_IMAGE_SELECTOR),
      async (image) => {
        const blob = await loadGeneratedImage(image);
        const data = arrayBufferToBase64(await blob.arrayBuffer());
        image.src = `data:image/png;base64,${data}`;
        image.removeAttribute('data-chat-generated-image');
      },
    ),
  );

  return new Blob([clone.innerHTML], { type: 'text/html' });
}

export async function copyChatReply(content: HTMLElement | null, plainText: string) {
  const clipboard = navigator.clipboard;
  if (!content) {
    await clipboard.writeText(plainText);
    return;
  }

  const image = content.querySelector<HTMLImageElement>(GENERATED_IMAGE_SELECTOR);
  const richCopyAvailable =
    typeof ClipboardItem !== 'undefined' && typeof clipboard?.write === 'function';
  if (!richCopyAvailable) {
    if (image) {
      throw new Error('Image clipboard copy is not supported');
    }
    await clipboard.writeText(plainText);
    return;
  }

  // Give the browser the clipboard item during the click, before the image fetch completes.
  const item =
    image && !plainText.trim()
      ? new ClipboardItem({ 'image/png': loadGeneratedImage(image) })
      : new ClipboardItem({
          'text/html': createRichReply(content),
          'text/plain': new Blob([plainText], { type: 'text/plain' }),
        });
  await clipboard.write([item]);
}
