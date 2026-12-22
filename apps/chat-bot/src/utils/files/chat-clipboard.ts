import { fetchImageBlob } from '@shared/document-generation/document-images';

import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function inlineImage(wrapper: HTMLElement) {
  const rendered = wrapper.querySelector<HTMLImageElement>('img[data-chat-image]');
  try {
    // Uploads render immediately. A generated image may still be waiting for its AI marker.
    const blob = rendered
      ? await fetchImageBlob(rendered.src)
      : await bakeAiBadge(wrapper.dataset.chatImageSource!);
    const image = wrapper.ownerDocument.createElement('img');
    image.src = await blobToDataUrl(blob);
    image.alt = wrapper.dataset.chatImageAlt ?? '';
    wrapper.replaceWith(image);
  } catch {
    // Keep the rest of the reply without falling back to an unmarked original.
    wrapper.remove();
  }
}

export async function getChatReplyHtml(content: HTMLElement, plainText = ''): Promise<string> {
  const clone = content.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('[data-copy-exclude], iframe, img:not([data-chat-image])')
    .forEach((element) => element.remove());

  const images = clone.querySelectorAll<HTMLElement>('[data-chat-image-source]');
  await Promise.all(Array.from(images, inlineImage));

  // Fullscreen buttons contain the images we just embedded.
  clone.querySelectorAll('button').forEach((button) => button.remove());
  clone
    .querySelectorAll<HTMLInputElement>('.task-list-item > input[type="checkbox"]')
    .forEach((checkbox) => {
      checkbox.replaceWith(clone.ownerDocument.createTextNode(checkbox.checked ? '☑' : '☐'));
    });
  clone.querySelectorAll('input').forEach((element) => element.remove());

  // KaTeX renders each formula as hidden MathML (with a TeX annotation) plus a CSS-dependent HTML
  // version. Without KaTeX's styles the paste target would show all of them, so keep only MathML.
  clone.querySelectorAll('.katex').forEach((formula) => {
    const math = formula.querySelector('math');
    if (!math) {
      return;
    }
    math.querySelectorAll('annotation').forEach((annotation) => annotation.remove());
    formula.replaceWith(math);
  });

  // The paste target does not have the chat's Tailwind styles.
  clone.querySelectorAll<HTMLParagraphElement>('p.whitespace-pre-wrap').forEach((paragraph) => {
    paragraph.style.whiteSpace = 'pre-wrap';
  });

  if (!clone.textContent?.trim() && !clone.querySelector('img')) {
    // Reject the pending ClipboardItem to preserve the clipboard if nothing remains.
    if (!plainText.trim()) throw new Error('Nothing to copy');
    clone.textContent = plainText;
  }
  return clone.innerHTML;
}
