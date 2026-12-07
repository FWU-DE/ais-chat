import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import MarkdownDisplay from './markdown-display';

describe('MarkdownDisplay generated images', () => {
  it('renders an authorized generated attachment using its scaled-image URL', () => {
    const fileId = 'file_generated_abc-123';
    const markup = renderToStaticMarkup(
      <MarkdownDisplay generatedImageFileIds={new Set([fileId])}>
        {`![A red boat](attachment://${encodeURIComponent(fileId)})`}
      </MarkdownDisplay>,
    );

    expect(markup).toContain('data-chat-generated-image=""');
    expect(markup).toContain(
      `src="/api/files/${encodeURIComponent(fileId)}/scaled-image?width=768&amp;height=768"`,
    );
    expect(markup).toContain('ai-badge');
  });

  it('does not render generated attachment references absent from the message file mapping', () => {
    const markup = renderToStaticMarkup(
      <MarkdownDisplay generatedImageFileIds={new Set(['file_generated_other'])}>
        ![A red boat](attachment://file_generated_abc-123)
      </MarkdownDisplay>,
    );

    expect(markup).not.toContain('data-chat-generated-image');
  });

  it('does not render malformed attachment references or ordinary uploaded attachment URLs', () => {
    const markup = renderToStaticMarkup(
      <MarkdownDisplay generatedImageFileIds={new Set(['file_generated_bad'])}>
        {'![broken](attachment://file_generated_%E0%A4%A) ![upload](attachment://upload-1)'}
      </MarkdownDisplay>,
    );

    expect(markup).not.toContain('data-chat-generated-image');
  });

  it('renders ordinary external images with the default URL transform', () => {
    const markup = renderToStaticMarkup(
      <MarkdownDisplay>![External](https://example.com/image.png)</MarkdownDisplay>,
    );

    expect(markup).toContain('src="https://example.com/image.png"');
    expect(markup).toContain('alt="External"');
  });
});
