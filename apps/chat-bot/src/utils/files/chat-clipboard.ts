import aiBadge from '@/assets/ai-badge.png';
import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function getChatReplyHtml(content: HTMLElement): Promise<string> {
  const clone = content.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('[data-copy-exclude], button, iframe, img:not([data-generated-image])')
    .forEach((element) => {
      element.remove();
    });

  await Promise.all(
    Array.from(clone.querySelectorAll<HTMLImageElement>('img[data-generated-image]')).map(
      async (image) => {
        try {
          const source = new URL(image.dataset.generatedImageSource ?? '', image.baseURI);
          source.searchParams.set('width', String(MAX_SCALED_IMAGE_DIMENSION));
          source.searchParams.set('height', String(MAX_SCALED_IMAGE_DIMENSION));
          const blob = await bakeAiBadge(source.toString(), aiBadge.src);
          image.src = await blobToDataUrl(blob);
          image.removeAttribute('srcset');
          image.removeAttribute('data-generated-image');
          image.removeAttribute('data-generated-image-source');
        } catch {
          image.remove();
        }
      },
    ),
  );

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

  return clone.innerHTML;
}
