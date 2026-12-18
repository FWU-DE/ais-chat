// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';

import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

import { getChatReplyHtml } from './chat-clipboard';

vi.mock('@/utils/images/bake-ai-badge', () => ({ bakeAiBadge: vi.fn() }));

function copyHtml(html: string) {
  const container = document.createElement('div');
  container.innerHTML = html;
  return getChatReplyHtml(container);
}

describe('getChatReplyHtml', () => {
  const pending = '<span data-chat-image-source="/source" data-chat-image-alt="Wald"></span>';
  const png = new Blob(['marked'], { type: 'image/png' });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('marks a pending image and keeps only its data URL and alt text', async () => {
    vi.mocked(bakeAiBadge).mockResolvedValueOnce(png);
    const html = await copyHtml(`<p>Text</p>${pending}`);

    expect(bakeAiBadge).toHaveBeenCalledExactlyOnceWith('/source');
    expect(html).toBe(`<p>Text</p><img src="data:image/png;base64,${btoa('marked')}" alt="Wald">`);
  });

  it('copies an upload and a marked image in order without adding another marker', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => png }));
    const html = await copyHtml(
      '<span data-chat-image-source="/upload" data-chat-image-alt="Foto"><img data-chat-image src="blob:upload"></span>' +
        '<span data-chat-image-source="/source" data-chat-image-alt="Katze">' +
        '<button><img data-chat-image src="blob:ready" srcset="/source 2x"></button></span>',
    );

    expect(fetch).toHaveBeenCalledWith('blob:upload');
    expect(fetch).toHaveBeenCalledWith('blob:ready');
    expect(bakeAiBadge).not.toHaveBeenCalled();
    expect(html).toBe(
      ['Foto', 'Katze']
        .map((alt) => `<img src="data:image/png;base64,${btoa('marked')}" alt="${alt}">`)
        .join(''),
    );
  });

  it('omits a failed image and keeps the text and other images', async () => {
    vi.mocked(bakeAiBadge)
      .mockRejectedValueOnce(new Error('load failed'))
      .mockResolvedValueOnce(png);
    const html = await copyHtml(`${pending}<p>Text</p>${pending}`);
    expect(html).toBe(`<p>Text</p><img src="data:image/png;base64,${btoa('marked')}" alt="Wald">`);
  });

  it('rejects the clipboard write if no content remains', async () => {
    vi.mocked(bakeAiBadge).mockRejectedValueOnce(new Error('load failed'));
    await expect(copyHtml(`<p>${pending}</p>\n`)).rejects.toThrow('Nothing to copy');
  });

  it('excludes unrelated images, controls and display-only content', async () => {
    const html = await copyHtml(
      '<p>Text</p><img src="/photo.png"><button>Kopieren</button><div data-copy-exclude>Nur Anzeige</div>',
    );
    expect(html).toBe('<p>Text</p>');
    expect(bakeAiBadge).not.toHaveBeenCalled();
  });

  it('keeps task items and one copy of each formula', async () => {
    const html = await copyHtml(
      '<ul><li class="task-list-item"><input type="checkbox" checked> Erledigt</li></ul>' +
        '<span class="katex"><math><mi>x</mi><annotation>x</annotation></math><span class="katex-html">x</span></span>',
    );

    expect(html).toContain('☑ Erledigt');
    expect(html).toContain('<math><mi>x</mi></math>');
    expect(html).not.toContain('katex-html');
  });
});
