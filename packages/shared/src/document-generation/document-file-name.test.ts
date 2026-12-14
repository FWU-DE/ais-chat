import { describe, expect, it } from 'vitest';

import { createFileName } from './document-file-name';

describe('createFileName', () => {
  const create = (title: string | undefined) =>
    createFileName({ title, extension: '.docx', fallbackName: 'Dokument' });

  it('uses the title and appends the extension', () => {
    expect(create('Arbeitsblatt Bruchrechnen')).toBe('Arbeitsblatt Bruchrechnen.docx');
  });

  it('removes characters that are invalid in file names', () => {
    expect(create('Mathe: 1/2 <Test>?')).toBe('Mathe 1 2 Test.docx');
  });

  it('falls back when the title is missing or empty after cleaning', () => {
    expect(create(undefined)).toBe('Dokument.docx');
    expect(create(' ../ ')).toBe('Dokument.docx');
  });

  it('limits the length in bytes and keeps the extension', () => {
    const fileName = create('ä'.repeat(300));
    expect(new TextEncoder().encode(fileName).length).toBeLessThanOrEqual(200);
    expect(fileName.endsWith('.docx')).toBe(true);
  });
});
