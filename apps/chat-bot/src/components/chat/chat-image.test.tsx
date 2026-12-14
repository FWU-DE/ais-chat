// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TOOL_NAMES } from '@/types/tool-names';
import { getScaledImageUrl } from '@/utils/files/scaled-image';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';
import { getConversationImages } from '@/utils/images/conversation-images';

import { ChatImage, ConversationImagesContext } from './chat-image';
import MarkdownDisplay from './markdown-display';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) =>
    key === 'generated-image-alt' ? 'Generiertes Bild' : key,
}));
vi.mock('@/utils/images/bake-ai-badge', () => ({ bakeAiBadge: vi.fn() }));
vi.mock('@shared/logging', () => ({ logError: vi.fn() }));

describe('conversation images in Markdown', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.clearAllMocks();
    vi.mocked(bakeAiBadge).mockResolvedValue(new Blob(['baked']));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:baked');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const images = getConversationImages({
    messages: [
      { id: 'question', role: 'user' },
      { id: 'first', role: 'assistant' },
      {
        id: 'second',
        role: 'assistant',
        activitySteps: [
          {
            kind: 'tool',
            id: 'generation',
            tool: TOOL_NAMES.generateImage,
            generatedImageId: 'file_2',
          },
        ],
      },
    ],
    fileMapping: new Map([
      [
        'question',
        [
          { id: 'photo', name: 'Foto.png' },
          { id: 'notes', name: 'Notizen.pdf' },
        ],
      ],
      ['first', [{ id: 'file_1', name: 'Wald.png', metadata: { generatedImage: true } }]],
      ['replaced', [{ id: 'old', name: 'alt.png' }]],
    ]),
  });

  function renderAnswer(markdown = '![](attachment://file_1)') {
    return act(async () =>
      root.render(
        <ConversationImagesContext value={images}>
          <MarkdownDisplay renderImage={ChatImage}>{markdown}</MarkdownDisplay>
        </ConversationImagesContext>,
      ),
    );
  }

  it('keeps ordinary images alongside allowed attachments and marks only generated images', async () => {
    await renderAnswer(
      'Vorher ![  Wald  ](attachment://file_2) ![Logo](https://example.com/image.png) ' +
        '![](attachment://photo) ![See](attachment://file_1) Nachher ' +
        '![](attachment://notes) ![](attachment://old) ![](attachment://foreign) ![](javascript:alert)',
    );
    expect(
      Array.from(container.querySelectorAll('img'), (img) => [img.alt, img.getAttribute('src')]),
    ).toEqual([
      ['Wald', 'blob:baked'],
      ['Logo', 'https://example.com/image.png'],
      ['Foto.png', getScaledImageUrl('photo')],
      ['See', 'blob:baked'],
    ]);
    expect(container.innerHTML).toMatch(/Vorher .*<img .* Nachher/);
    expect(vi.mocked(bakeAiBadge).mock.calls).toEqual([
      [getScaledImageUrl('file_2')],
      [getScaledImageUrl('file_1')],
    ]);
  });

  it('keeps the previous URL usable on a quick switch back and releases it on unmount', async () => {
    await renderAnswer();
    vi.mocked(bakeAiBadge).mockReturnValue(new Promise(() => {}));

    await renderAnswer('![](attachment://file_2)');
    expect(container.querySelector('img')).toBeNull();
    await renderAnswer();
    expect(container.querySelector('img')?.src).toBe('blob:baked');
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:baked');

    await act(async () => root.render(null));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:baked');
  });

  it('keeps the source and fallback alt available for copy while the image is hidden', async () => {
    vi.mocked(bakeAiBadge).mockReturnValue(new Promise(() => {}));
    await renderAnswer();

    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('');
    const marker = container.querySelector<HTMLElement>('[data-chat-image-source]');
    expect(marker?.dataset).toMatchObject({
      chatImageSource: getScaledImageUrl('file_1'),
      chatImageAlt: 'Generiertes Bild',
    });
  });

  it('shows accessible text if marking fails', async () => {
    vi.mocked(bakeAiBadge).mockRejectedValue(new Error('canvas unavailable'));
    await renderAnswer();

    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('Generiertes Bild');
  });

  it('caps the model’s alt text', async () => {
    await renderAnswer(`![${'a'.repeat(500)}](attachment://file_1)`);
    expect(container.querySelector('img')?.alt).toBe('a'.repeat(200));
  });

  it('retains the usual image behavior outside assistant answers', async () => {
    const url = 'https://example.com/logo.png';
    await act(async () => root.render(<MarkdownDisplay>{`![Logo](${url})`}</MarkdownDisplay>));
    expect(container.querySelector('img')?.src).toBe(url);
    expect(bakeAiBadge).not.toHaveBeenCalled();
  });
});
