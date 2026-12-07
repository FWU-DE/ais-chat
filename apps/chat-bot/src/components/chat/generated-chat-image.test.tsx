import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { GeneratedChatImage } from './generated-chat-image';

describe('GeneratedChatImage', () => {
  it('renders the clean source with the AI badge overlaid eagerly', () => {
    const markup = renderToStaticMarkup(
      <GeneratedChatImage
        src="/api/files/file_generated_image/scaled-image?width=768&height=768"
        alt="A red boat"
      />,
    );

    expect(markup).toContain(
      'src="/api/files/file_generated_image/scaled-image?width=768&amp;height=768"',
    );
    expect(markup).toContain('data-chat-generated-image-badge="true"');
    expect(markup).toContain('ai-badge');
    expect(markup).toContain('loading="eager"');
    expect(markup.match(/<img/g)).toHaveLength(2);
  });
});
