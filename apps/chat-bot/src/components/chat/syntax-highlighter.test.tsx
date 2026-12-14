import { renderToString } from 'react-dom/server';
import { PrismAsyncLight } from 'react-syntax-highlighter';
import { beforeAll, describe, expect, it } from 'vitest';

import { SyntaxHighlighter } from './syntax-highlighter';

const asyncHighlighter = PrismAsyncLight as unknown as {
  loadAstGenerator: () => Promise<void>;
  loadLanguage: (language: string) => Promise<void>;
};

function render(language: string | undefined, code: string) {
  return renderToString(
    <SyntaxHighlighter language={language} customStyle={{}}>
      {code}
    </SyntaxHighlighter>,
  );
}

describe('SyntaxHighlighter', () => {
  // the highlighter only checks the language against refractor once refractor has loaded
  beforeAll(async () => {
    await asyncHighlighter.loadAstGenerator();
    await asyncHighlighter.loadLanguage('typescript');
  });

  it('renders code without a language as plain text', () => {
    const html = render(undefined, 'broken');

    expect(html).toContain('broken');
    expect(html).not.toContain('class="token"');
  });

  it('renders code with an unknown language as plain text', () => {
    const html = render('notalanguage', 'broken');

    expect(html).toContain('broken');
    expect(html).not.toContain('class="token"');
  });

  it('highlights code with a known language', () => {
    const html = render('typescript', 'const x: number = 1;');

    expect(html).toContain('class="token"');
  });
});
