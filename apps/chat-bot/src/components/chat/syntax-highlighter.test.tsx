import { renderToString } from 'react-dom/server';
import { PrismAsyncLight } from 'react-syntax-highlighter';
import { beforeAll, describe, expect, it } from 'vitest';

import { SyntaxHighlighter } from './syntax-highlighter';

describe('SyntaxHighlighter', () => {
  // the highlighter only checks the language against refractor once refractor has loaded
  beforeAll(async () => {
    await (
      PrismAsyncLight as unknown as { loadAstGenerator: () => Promise<void> }
    ).loadAstGenerator();
  });

  it('renders code without a language as plain text', () => {
    const html = renderToString(
      <SyntaxHighlighter language={undefined} customStyle={{}}>
        broken
      </SyntaxHighlighter>,
    );

    expect(html).toContain('broken');
  });
});
