// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock('./toast', () => ({
  useToast: () => mocks,
}));

import CopyToClipboardButton from './clipboard-button';

class MockClipboardItem {
  static supports = vi.fn(() => true);

  constructor(readonly items: Record<string, Blob | Promise<Blob>>) {}
}

function mountButton({
  text,
  getHtml,
}: {
  text: string;
  getHtml?: () => string | Promise<string>;
}) {
  const container = document.createElement('div');
  document.body.append(container);
  let root: Root;

  act(() => {
    root = createRoot(container);
    root.render(<CopyToClipboardButton text={text} getHtml={getHtml} />);
  });

  return {
    button: container.querySelector<HTMLButtonElement>('button')!,
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

function setClipboard(clipboard: Partial<Clipboard>) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: clipboard,
  });
}

describe('CopyToClipboardButton rich clipboard', () => {
  const mounted: Array<() => void> = [];

  afterEach(() => {
    mounted.splice(0).forEach((unmount) => unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    mocks.success.mockReset();
    mocks.error.mockReset();
  });

  it('writes HTML and plain-text clipboard representations when rich clipboard is supported', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    setClipboard({ write, writeText: vi.fn() });
    vi.stubGlobal('ClipboardItem', MockClipboardItem);
    let resolveHtml!: (html: string) => void;
    const getHtml = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveHtml = resolve;
        }),
    );
    const harness = mountButton({ text: 'plain text', getHtml });
    mounted.push(harness.unmount);

    act(() => harness.button.click());
    expect(write).toHaveBeenCalledOnce(); // The click still has user activation.
    await act(async () => resolveHtml('<p><strong>formatted</strong></p>'));

    expect(getHtml).toHaveBeenCalledOnce();
    expect(write).toHaveBeenCalledOnce();
    const [item] = write.mock.calls[0]![0] as [MockClipboardItem];
    expect(await (await item.items['text/html']!).text()).toBe('<p><strong>formatted</strong></p>');
    expect(await (await item.items['text/plain']!).text()).toBe('plain text');
    expect(mocks.success).toHaveBeenCalledWith('copy-clipboard-success');
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it('falls back to plain text if ClipboardItem does not support HTML', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ write: vi.fn(), writeText });
    vi.stubGlobal(
      'ClipboardItem',
      class extends MockClipboardItem {
        static supports = vi.fn(() => false);
      },
    );
    const getHtml = vi.fn(() => '<p>formatted</p>');
    const harness = mountButton({ text: 'plain fallback', getHtml });
    mounted.push(harness.unmount);

    await act(async () => harness.button.click());

    expect(getHtml).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith('plain fallback');
    expect(mocks.success).toHaveBeenCalledWith('copy-clipboard-success');
  });

  it('falls back to plain text when no rich representation is supplied', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    const harness = mountButton({ text: 'plain text' });
    mounted.push(harness.unmount);

    await act(async () => harness.button.click());

    expect(writeText).toHaveBeenCalledWith('plain text');
    expect(mocks.success).toHaveBeenCalledWith('copy-clipboard-success');
  });

  it('falls back to plain text when ClipboardItem is unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ write: vi.fn(), writeText });
    vi.stubGlobal('ClipboardItem', undefined);
    const getHtml = vi.fn(() => '<p>formatted</p>');
    const harness = mountButton({ text: 'plain fallback', getHtml });
    mounted.push(harness.unmount);

    await act(async () => harness.button.click());

    expect(getHtml).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith('plain fallback');
    expect(mocks.success).toHaveBeenCalledWith('copy-clipboard-success');
  });

  it.each(['', '\n\n'])(
    'keeps the clipboard untouched when the plain fallback is %j',
    async (text) => {
      const writeText = vi.fn();
      setClipboard({ writeText });
      const harness = mountButton({ text, getHtml: () => '<img alt="Wald">' });
      mounted.push(harness.unmount);

      await act(async () => harness.button.click());

      expect(writeText).not.toHaveBeenCalled();
      expect(mocks.success).not.toHaveBeenCalled();
      expect(mocks.error).not.toHaveBeenCalled();
    },
  );

  it('reports clipboard permission failures', async () => {
    const write = vi
      .fn()
      .mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    setClipboard({ write });
    vi.stubGlobal('ClipboardItem', MockClipboardItem);
    const harness = mountButton({ text: 'plain text', getHtml: () => '<p>formatted</p>' });
    mounted.push(harness.unmount);

    await act(async () => harness.button.click());

    expect(mocks.error).toHaveBeenCalledWith('copy-clipboard-error');
    expect(mocks.success).not.toHaveBeenCalled();
  });
});
