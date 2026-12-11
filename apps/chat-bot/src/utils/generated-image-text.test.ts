import { describe, expect, it } from 'vitest';

import { replaceGeneratedImages } from './generated-image-text';

const LABEL = 'Generiertes Bild';

describe('replaceGeneratedImages', () => {
  it('replaces an image with the label at its position', () => {
    expect(
      replaceGeneratedImages('Hier ist es:\n\n![Katze](attachment://file-1)\n\nViel Spaß.', LABEL),
    ).toBe('Hier ist es:\n\nGeneriertes Bild\n\nViel Spaß.');
  });

  it('keeps the surrounding text of a line unchanged', () => {
    expect(replaceGeneratedImages('Vor ![](attachment://file-1) nach', LABEL)).toBe(
      'Vor Generiertes Bild nach',
    );
  });

  it('replaces several images in order', () => {
    expect(
      replaceGeneratedImages('![a](attachment://one) und ![b](attachment://two "Titel")', LABEL),
    ).toBe('Generiertes Bild und Generiertes Bild');
  });

  it('gives only the label for an image-only answer', () => {
    expect(replaceGeneratedImages('![](attachment://file-1)', LABEL)).toBe(LABEL);
  });

  it('removes images when the label is empty', () => {
    expect(replaceGeneratedImages('Text\n\n![](attachment://file-1)', '')).toBe('Text\n\n');
  });

  it('keeps an image inside inline code unchanged', () => {
    const markdown = 'Syntax: `![](attachment://file-1)` und ![](attachment://file-2)';
    expect(replaceGeneratedImages(markdown, LABEL)).toBe(
      'Syntax: `![](attachment://file-1)` und Generiertes Bild',
    );
  });

  it('keeps an image inside a fenced code block unchanged', () => {
    const markdown =
      'Beispiel:\n\n```md\n![](attachment://file-1)\n```\n\n![](attachment://file-2)';
    expect(replaceGeneratedImages(markdown, LABEL)).toBe(
      'Beispiel:\n\n```md\n![](attachment://file-1)\n```\n\nGeneriertes Bild',
    );
  });

  it('leaves text and other images unchanged', () => {
    const markdown = 'Text mit **Fett** und ![extern](https://example.com/bild.png) und Link.';
    expect(replaceGeneratedImages(markdown, LABEL)).toBe(markdown);
  });
});
