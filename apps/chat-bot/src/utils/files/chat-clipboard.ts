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
