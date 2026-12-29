// @vitest-environment jsdom

import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TOOL_NAMES } from '@/types/tool-names';
import { getScaledImageUrl } from '@/utils/files/scaled-image';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';
import { getConversationImages } from '@/utils/images/conversation-images';

import { ChatImage, ConversationImagesContext } from './chat-image';
import { ChatImageLabelsProvider, useChatImageLabels } from './chat-image-labels';
import MarkdownDisplay from './markdown-display';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) =>
    key === 'generated-image-alt' ? 'Generiertes Bild' : key,
}));
vi.mock('@/utils/images/bake-ai-badge', () => ({ bakeAiBadge: vi.fn() }));
vi.mock('@shared/logging', () => ({ logError: vi.fn() }));
vi.mock('../common/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

describe('conversation images in Markdown', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.resetAllMocks();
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

  function renderAnswer(markdown = '![](attachment://file_1)', controls?: ReactNode) {
    return act(async () =>
      root.render(
        <ConversationImagesContext value={images}>
          <ChatImageLabelsProvider>
            {controls}
            <MarkdownDisplay renderImage={ChatImage}>{markdown}</MarkdownDisplay>
          </ChatImageLabelsProvider>
        </ConversationImagesContext>,
      ),
    );
  }

  function HideLabelButton() {
    const { setBadgeVisible } = useChatImageLabels();
    return <button onClick={() => setBadgeVisible('file_1', false)}>Hide label</button>;
  }

  async function openRepeatedImage() {
    const original = '![](attachment://file_1)';
    await renderAnswer(original, <HideLabelButton />);
    await act(async () => container.querySelector('button')!.click());

    let resolve!: (blob: Blob) => void;
    let reject!: (error: Error) => void;
    vi.mocked(bakeAiBadge).mockReturnValueOnce(
      new Promise((done, fail) => {
        resolve = done;
        reject = fail;
      }),
    );
    await renderAnswer(`${original} ![Again](attachment://file_1)`);
    await act(async () => container.querySelector<HTMLImageElement>('img[alt="Again"]')!.click());
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    const toggle = dialog.querySelector<HTMLButtonElement>('[role="switch"]')!;
    const image = dialog.querySelector('img')!;
    expect(image.src).toBe(new URL(getScaledImageUrl('file_1'), document.baseURI).href);
    Object.defineProperties(image, { naturalWidth: { value: 800 }, naturalHeight: { value: 800 } });
    await act(async () => {
      image.dispatchEvent(new Event('load'));
    });
    return { dialog, image, toggle, resolve, reject };
  }

  it('keeps the viewer open and enables the switch when a repeated image finishes marking', async () => {
    const { dialog, image, toggle, resolve } = await openRepeatedImage();
    expect(toggle.disabled).toBe(true);
    await act(async () => resolve(new Blob(['marked'])));
    expect(toggle.disabled).toBe(false);
    const width = image.style.width;
    expect(width).not.toBe('');
    await act(async () => toggle.click());
    expect(dialog.isConnected).toBe(true);
    expect(image.src).toBe('blob:baked');
    expect(toggle.disabled).toBe(true);
    expect(image.style.width).toBe(width);
    expect((image.nextElementSibling as HTMLElement).style.width).toBe(width);
    expect(Array.from(container.querySelectorAll('img'), (img) => img.src)).toEqual([
      'blob:baked',
      'blob:baked',
    ]);
  });

  it('keeps copy and download enabled for the unmarked image if marking fails', async () => {
    const { dialog, toggle, reject } = await openRepeatedImage();
    await act(async () => reject(new Error('canvas unavailable')));
    expect(dialog.isConnected).toBe(true);
    expect(toggle.disabled).toBe(true);
    expect(
      dialog.querySelector<HTMLButtonElement>('[data-testid="image-copy-button"]')?.disabled,
    ).toBe(false);
    expect(
      dialog.querySelector<HTMLButtonElement>('[data-testid="image-download-button"]')?.disabled,
    ).toBe(false);
  });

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

  describe('in a shared chat', () => {
    const sessionUrl = (id: string) =>
      `/api/v1/shared-chat/files/${id}/scaled-image?inviteCode=code&sharedSessionId=session-1`;
    const sharedImages = getConversationImages({
      messages: [
        {
          id: 'answer',
          role: 'assistant',
          activitySteps: [
            {
              kind: 'tool',
              id: 'generation',
              tool: TOOL_NAMES.generateImage,
              generatedImageId: 'file_1',
            },
          ],
        },
      ],
      imageUrl: (file) => sessionUrl(file.id),
    });

    function renderShared(controls?: ReactNode) {
      return act(async () =>
        root.render(
          <ConversationImagesContext value={sharedImages}>
            <ChatImageLabelsProvider>
              {controls}
              <MarkdownDisplay renderImage={ChatImage}>
                {'![Ein Wald](attachment://file_1)'}
              </MarkdownDisplay>
            </ChatImageLabelsProvider>
          </ConversationImagesContext>,
        ),
      );
    }

    it('loads the image through the access of the session and marks it', async () => {
      await renderShared();

      expect(vi.mocked(bakeAiBadge).mock.calls).toEqual([
        [expect.stringContaining('/api/v1/shared-chat/files/file_1/scaled-image')],
      ]);
      expect(vi.mocked(bakeAiBadge).mock.calls[0]![0]).toContain('sharedSessionId=session-1');
      expect(vi.mocked(bakeAiBadge).mock.calls[0]![0]).not.toContain('/api/files/');
      expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:baked');
    });

    it('opens the fullscreen view with the AI-label switch for a student', async () => {
      await renderShared();
      await act(async () => container.querySelector<HTMLImageElement>('img')!.click());

      const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(dialog).not.toBeNull();
      expect(dialog.querySelector('[role="switch"]')).not.toBeNull();
      expect(dialog.querySelector('[data-testid="image-copy-button"]')).not.toBeNull();
      expect(dialog.querySelector('[data-testid="image-download-button"]')).not.toBeNull();
    });

    it('shows the original in the session again after the label is switched off', async () => {
      function HideLabelButton() {
        const { setBadgeVisible } = useChatImageLabels();
        return <button onClick={() => setBadgeVisible('file_1', false)}>Hide label</button>;
      }
      await renderShared(<HideLabelButton />);
      await act(async () => container.querySelector('button')!.click());

      const source = container.querySelector('img')?.getAttribute('src');
      expect(source).toContain('/api/v1/shared-chat/files/file_1/scaled-image');
      expect(source).toContain('sharedSessionId=session-1');
    });

    it('starts with the label on again after a reload', async () => {
      await renderShared();

      expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:baked');
    });
  });
});
