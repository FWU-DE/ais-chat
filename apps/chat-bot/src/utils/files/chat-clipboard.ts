export function getChatReplyHtml(content: HTMLElement): string {
  const clone = content.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[data-copy-exclude], button, iframe, img').forEach((element) => {
    element.remove();
  });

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
