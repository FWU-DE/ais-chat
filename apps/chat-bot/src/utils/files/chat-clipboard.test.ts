// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ bakeAiBadge: vi.fn() }));

vi.mock('@/utils/images/bake-ai-badge', () => ({ bakeAiBadge: mocks.bakeAiBadge }));
vi.mock('@/assets/ai-badge.png', () => ({ default: { src: '/ai-badge.png' } }));

import { getChatReplyHtml } from './chat-clipboard';

function contentOf(html: string) {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
}

describe('getChatReplyHtml', () => {
  beforeEach(() => {
    mocks.bakeAiBadge.mockReset();
    mocks.bakeAiBadge.mockResolvedValue(new Blob(['baked'], { type: 'image/png' }));
  });

  it('keeps a generated image as a data URL with the AI badge baked in', async () => {
    const content = contentOf(
      '<p>Hier:</p><img data-generated-image="" data-generated-image-source="/api/files/file_abc/scaled-image?width=1000&amp;height=1000" alt="Generiertes Bild" src="blob:http://localhost/abc" srcset="/x 2x">',
    );

    const html = await getChatReplyHtml(content);

    expect(mocks.bakeAiBadge).toHaveBeenCalledWith(
      expect.stringContaining('/api/files/file_abc/scaled-image?width=1000&height=1000'),
      '/ai-badge.png',
    );
    const doc = contentOf(html);
    const image = doc.querySelector('img');
    expect(image?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(image?.hasAttribute('srcset')).toBe(false);
    expect(image?.hasAttribute('data-generated-image')).toBe(false);
    expect(image?.hasAttribute('data-generated-image-source')).toBe(false);
    expect(image?.getAttribute('alt')).toBe('Generiertes Bild');
  });

  it('removes a generated image when it cannot be baked', async () => {
    mocks.bakeAiBadge.mockRejectedValue(new Error('load failed'));
    const content = contentOf(
      '<p>Text</p><img data-generated-image="" data-generated-image-source="/api/files/file_abc/scaled-image?width=1000&amp;height=1000" src="blob:http://localhost/abc">',
    );

    const html = await getChatReplyHtml(content);

    expect(contentOf(html).querySelector('img')).toBeNull();
    expect(contentOf(html).textContent).toBe('Text');
  });

  it('removes images that are not generated images', async () => {
    const content = contentOf('<p>Text</p><img src="https://example.com/bild.png" alt="Bild">');

    const html = await getChatReplyHtml(content);

    expect(mocks.bakeAiBadge).not.toHaveBeenCalled();
    expect(contentOf(html).querySelector('img')).toBeNull();
    expect(html).toBe('<p>Text</p>');
  });

  it('removes buttons and excluded elements', async () => {
    const content = contentOf(
      '<p>Text</p><button>Kopieren</button><div data-copy-exclude="">Nur Anzeige</div>',
    );

    const html = await getChatReplyHtml(content);

    expect(html).toBe('<p>Text</p>');
  });

  it('keeps the existing text formatting of task items and formulas', async () => {
    const content = contentOf(
      '<ul><li class="task-list-item"><input type="checkbox" checked=""> Erledigt</li></ul>' +
        '<span class="katex"><span class="katex-mathml"><math><semantics><mi>x</mi><annotation encoding="application/x-tex">x</annotation></semantics></math></span><span class="katex-html">x</span></span>',
    );

    const html = await getChatReplyHtml(content);

    expect(html).toContain('☑ Erledigt');
    expect(html).toContain('<math>');
    expect(html).not.toContain('annotation');
    expect(html).not.toContain('katex-html');
  });
});
