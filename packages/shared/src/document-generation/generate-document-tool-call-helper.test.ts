import { describe, expect, it } from 'vitest';

import { generateDocumentArgsSchema } from './generate-document-tool-call-helper';

describe('generateDocumentArgsSchema', () => {
  it('trims title and content', () => {
    const parsed = generateDocumentArgsSchema.parse({
      format: 'docx',
      title: '  Titel  ',
      content: '  # Inhalt  ',
    });

    expect(parsed).toEqual({ format: 'docx', title: 'Titel', content: '# Inhalt' });
  });

  it.each([
    { format: 'txt', title: 'a', content: 'b' },
    { format: 'docx', title: '   ', content: 'b' },
    { format: 'docx', title: 'a', content: '' },
    { format: 'docx', title: 'a'.repeat(81), content: 'b' },
    { format: 'docx', title: 'a', content: 'b'.repeat(100_001) },
    { format: 'html', title: 'a', content: '# Not HTML' },
  ])('rejects invalid args %#', (args) => {
    expect(generateDocumentArgsSchema.safeParse(args).success).toBe(false);
  });

  it('accepts a complete HTML document for html output', () => {
    expect(
      generateDocumentArgsSchema.safeParse({
        format: 'html',
        title: 'Interaktiv',
        content: '<!doctype html><html><body><p>Hallo</p></body></html>',
      }).success,
    ).toBe(true);
  });
});
