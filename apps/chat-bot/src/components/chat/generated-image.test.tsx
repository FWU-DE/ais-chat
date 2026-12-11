// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) =>
    key === 'generated-image-alt' ? 'Generiertes Bild' : key,
}));

vi.mock('@/utils/images/bake-ai-badge', () => ({
  bakeAiBadge: vi.fn(),
}));

vi.mock('@shared/logging', () => ({
  logError: vi.fn(),
}));

import { logError } from '@shared/logging';

import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

import {
  GeneratedImage,
  getGeneratedImageAlt,
  getGeneratedImageSourceSrc,
  getGeneratedImageSrc,
  withoutAnswerImages,
} from './generated-image';
import MarkdownDisplay from './markdown-display';

const roots: Root[] = [];

function render(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(element);
  });
  return container;
}

async function flushEffects() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

afterEach(() => {
  act(() => {
    roots.splice(0).forEach((root) => root.unmount());
  });
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mockBakedImage() {
  vi.mocked(bakeAiBadge).mockResolvedValue(new Blob(['baked']));
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:baked');
}

describe('getGeneratedImageSrc', () => {
  it('maps an attachment reference to the scaled-image route of that file', () => {
    expect(getGeneratedImageSrc('attachment://file_abc')).toBe(
      '/api/files/file_abc/scaled-image?width=200&height=200',
    );
  });

  it('keeps an encoded file ID encoded once', () => {
    expect(getGeneratedImageSrc('attachment://file%2Fa%20b')).toBe(
      '/api/files/file%2Fa%20b/scaled-image?width=200&height=200',
    );
  });

  it.each([
    'https://example.com/image.png',
    'data:image/png;base64,AAAA',
    '/api/files/file_abc/scaled-image',
    'attachment://',
    'attachment://%E0%A4%A',
  ])('returns undefined for %s', (src) => {
    expect(getGeneratedImageSrc(src)).toBeUndefined();
  });

  it('returns undefined when there is no source', () => {
    expect(getGeneratedImageSrc(undefined)).toBeUndefined();
  });
});

describe('getGeneratedImageSourceSrc', () => {
  it('maps an attachment reference to the full-size scaled-image route', () => {
    expect(getGeneratedImageSourceSrc('attachment://file_abc')).toBe(
      '/api/files/file_abc/scaled-image?width=1000&height=1000',
    );
  });

  it('returns undefined for an external image', () => {
    expect(getGeneratedImageSourceSrc('https://example.com/image.png')).toBeUndefined();
  });
});

describe('getGeneratedImageAlt', () => {
  it('uses a non-empty alt text trimmed', () => {
    expect(getGeneratedImageAlt('  Eine Katze am Fenster  ', 'Generiertes Bild')).toBe(
      'Eine Katze am Fenster',
    );
  });

  it.each(['', '   ', '\n\t'])('falls back for blank alt %j', (alt) => {
    expect(getGeneratedImageAlt(alt, 'Generiertes Bild')).toBe('Generiertes Bild');
  });

  it('falls back when there is no alt text', () => {
    expect(getGeneratedImageAlt(undefined, 'Generiertes Bild')).toBe('Generiertes Bild');
  });

  it('truncates a long alt text', () => {
    expect(getGeneratedImageAlt('a'.repeat(500), 'Generiertes Bild')).toBe('a'.repeat(200));
  });
});

describe('GeneratedImage', () => {
  it('renders the baked image with the fixed label and the source URL', async () => {
    mockBakedImage();
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const container = render(<GeneratedImage src="attachment://file_abc" />);
    await flushEffects();

    expect(vi.mocked(bakeAiBadge).mock.calls[0]?.[0]).toBe(
      '/api/files/file_abc/scaled-image?width=1000&height=1000',
    );
    const image = container.querySelector('img[alt="Generiertes Bild"]');
    expect(image?.getAttribute('src')).toBe('blob:baked');
    expect(image?.getAttribute('data-generated-image-source')).toBe(
      '/api/files/file_abc/scaled-image?width=1000&height=1000',
    );
    expect(container.querySelectorAll('img')).toHaveLength(1);

    act(() => {
      roots.splice(0).forEach((root) => root.unmount());
    });
    expect(revokeSpy).toHaveBeenCalledWith('blob:baked');
  });

  it('renders nothing while the badge is being baked', () => {
    vi.mocked(bakeAiBadge).mockReturnValue(new Promise(() => {}));

    const container = render(<GeneratedImage src="attachment://file_abc" />);

    expect(container.querySelector('img')).toBeNull();
  });

  it('falls back to the plain scaled image when baking fails', async () => {
    const error = new Error('Failed to load image');
    vi.mocked(bakeAiBadge).mockRejectedValue(error);

    const container = render(<GeneratedImage src="attachment://file_abc" />);
    await flushEffects();

    const image = container.querySelector('img[alt="Generiertes Bild"]');
    expect(image?.getAttribute('src')).toContain('/api/files/file_abc/scaled-image?width=200');
    expect(logError).toHaveBeenCalledWith('Failed to bake AI badge into generated image', error);
  });

  it('uses the model alt text when it is given', async () => {
    mockBakedImage();

    const container = render(<GeneratedImage src="attachment://file_abc" alt="Ein roter Ballon" />);
    await flushEffects();

    expect(container.querySelector('img[alt="Ein roter Ballon"]')).not.toBeNull();
    expect(container.querySelector('img[alt="Generiertes Bild"]')).toBeNull();
  });

  it('renders nothing for an external image', () => {
    const container = render(<GeneratedImage src="https://example.com/image.png" />);

    expect(bakeAiBadge).not.toHaveBeenCalled();
    expect(container.querySelector('img')).toBeNull();
    expect(container.innerHTML).toBe('');
  });
});

describe('MarkdownDisplay images', () => {
  beforeEach(() => {
    mockBakedImage();
  });

  it('renders the generated image at its position in the text', async () => {
    const container = render(
      <MarkdownDisplay>{'Vorher\n\n![](attachment://file_abc)\n\nNachher'}</MarkdownDisplay>,
    );
    await flushEffects();

    const images = container.querySelectorAll('img[alt="Generiertes Bild"]');
    expect(images).toHaveLength(1);
    expect(images[0]?.getAttribute('src')).toBe('blob:baked');
    expect(container.textContent).toContain('Vorher');
    expect(container.textContent).toContain('Nachher');
  });

  it('does not render an external image from the text', () => {
    const container = render(
      <MarkdownDisplay>{'![x](https://example.com/a.png)'}</MarkdownDisplay>,
    );

    expect(container.querySelector('img[alt="Generiertes Bild"]')).toBeNull();
    expect(container.querySelector('img[src*="example.com"]')).toBeNull();
  });

  it('uses the Markdown alt text of a generated image', async () => {
    const container = render(
      <MarkdownDisplay>{'![Ein Haus am See](attachment://file_abc)'}</MarkdownDisplay>,
    );
    await flushEffects();

    expect(container.querySelector('img[alt="Ein Haus am See"]')).not.toBeNull();
  });
});

describe('withoutAnswerImages', () => {
  const files = [
    { id: 'file_image', name: 'generated.png' },
    { id: 'file_doc', name: 'report.pdf' },
  ];

  it('removes images from assistant answers and keeps other files', () => {
    expect(withoutAnswerImages('assistant', files)).toEqual([
      { id: 'file_doc', name: 'report.pdf' },
    ]);
  });

  it('keeps user attachments unchanged', () => {
    expect(withoutAnswerImages('user', files)).toBe(files);
  });

  it('passes undefined through', () => {
    expect(withoutAnswerImages('assistant', undefined)).toBeUndefined();
  });
});
