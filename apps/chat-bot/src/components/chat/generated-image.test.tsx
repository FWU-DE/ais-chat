// @vitest-environment jsdom

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) =>
    key === 'generated-image-alt' ? 'Generiertes Bild' : key,
}));

import { GeneratedImage, getGeneratedImageSrc, withoutAnswerImages } from './generated-image';
import MarkdownDisplay from './markdown-display';

function render(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  act(() => {
    createRoot(container).render(element);
  });
  return container;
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

describe('GeneratedImage', () => {
  it('renders the scaled image with the fixed label and the AI badge', () => {
    const container = render(<GeneratedImage src="attachment://file_abc" />);

    const image = container.querySelector('img[alt="Generiertes Bild"]');
    expect(image?.getAttribute('src')).toContain('/api/files/file_abc/scaled-image');
    expect(container.querySelectorAll('img')).toHaveLength(2);
  });

  it('renders nothing for an external image', () => {
    const container = render(<GeneratedImage src="https://example.com/image.png" />);

    expect(container.querySelector('img')).toBeNull();
    expect(container.innerHTML).toBe('');
  });
});

describe('MarkdownDisplay images', () => {
  it('renders the generated image at its position in the text', () => {
    const container = render(
      <MarkdownDisplay>{'Vorher\n\n![](attachment://file_abc)\n\nNachher'}</MarkdownDisplay>,
    );

    const images = container.querySelectorAll('img[alt="Generiertes Bild"]');
    expect(images).toHaveLength(1);
    expect(images[0]?.getAttribute('src')).toContain('/api/files/file_abc/scaled-image');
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
