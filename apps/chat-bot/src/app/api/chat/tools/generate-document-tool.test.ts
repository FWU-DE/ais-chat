import { describe, expect, it } from 'vitest';

import { buildGenerateDocumentTool, generateDocumentActivity } from './generate-document-tool';

describe('buildGenerateDocumentTool', () => {
  it('exposes the tool definition', () => {
    const { definition } = buildGenerateDocumentTool({ includePlots: true });

    expect(definition.name).toBe('generate_document');
    expect(definition.description).toContain('docx');
    expect(definition.parameters).toMatchObject({
      required: ['format', 'title', 'content'],
      additionalProperties: false,
      properties: {
        format: { enum: ['docx', 'pdf', 'html', 'pptx'] },
        title: { minLength: 1, maxLength: 80 },
        content: { minLength: 1, maxLength: 100_000 },
      },
    });
    expect(definition.parameters).toMatchObject({
      properties: {
        content: { description: expect.stringContaining('<!doctype html>') },
      },
    });
  });

  it('returns the created file name', async () => {
    const result = await buildGenerateDocumentTool({ includePlots: true }).handler({
      format: 'docx',
      title: ' Mein Bericht ',
      content: '# Hallo',
    });

    expect(result).toEqual({ status: 'created', fileName: 'Mein Bericht.docx' });
  });

  it('falls back to a default file name for unusable titles', async () => {
    const result = await buildGenerateDocumentTool({ includePlots: true }).handler({
      format: 'docx',
      title: '../',
      content: '# Hallo',
    });

    expect(result).toEqual({ status: 'created', fileName: 'Dokument.docx' });
  });

  it('returns an error describing invalid arguments', async () => {
    const result = await buildGenerateDocumentTool({ includePlots: true }).handler({
      format: 'txt',
      title: '',
    });

    expect(result).toEqual({
      error: expect.stringMatching(/^Invalid arguments \(.*format.*title.*content.*\)\.$/),
    });
  });
});

describe('generateDocumentActivity', () => {
  it('creates a step with the document payload', () => {
    const step = generateDocumentActivity.createStep({
      id: 'call-1',
      name: 'generate_document',
      arguments: JSON.stringify({ format: 'docx', title: 'Bericht', content: '# Hallo' }),
    });

    expect(step).toEqual({
      kind: 'tool',
      id: 'call-1',
      tool: 'generate_document',
      document: { title: 'Bericht', format: 'docx', content: '# Hallo' },
    });
  });

  it('applies the file name from the result', () => {
    const step = generateDocumentActivity.createStep({
      id: 'call-1',
      name: 'generate_document',
      arguments: JSON.stringify({ format: 'docx', title: 'Bericht', content: '# Hallo' }),
    });

    expect(
      generateDocumentActivity.applyResult!(step, { status: 'created', fileName: 'Bericht.docx' }),
    ).toEqual({ ...step, detail: 'Bericht.docx' });
  });

  it('leaves a step without document unchanged', () => {
    const step = { kind: 'tool', id: 'call-2', tool: 'generate_document' } as const;

    expect(
      generateDocumentActivity.applyResult!(step, { status: 'created', fileName: 'Bericht.docx' }),
    ).toBe(step);
  });

  it.each(['{"format":"docx"}', 'not json', ''])(
    'creates a plain step for unusable arguments %j',
    (args) => {
      const step = generateDocumentActivity.createStep({
        id: 'call-2',
        name: 'generate_document',
        arguments: args,
      });

      expect(step).toEqual({ kind: 'tool', id: 'call-2', tool: 'generate_document' });
    },
  );

  it('parses persisted results', () => {
    const result = { status: 'created', fileName: 'Bericht.docx' };

    expect(generateDocumentActivity.parsePersistedResult(result)).toEqual(result);
  });

  it('normalizes persisted errors', () => {
    expect(generateDocumentActivity.parsePersistedResult({ error: 'boom' })).toEqual({
      error: 'boom',
    });
    expect(generateDocumentActivity.parsePersistedResult('boom')).toEqual({ error: 'boom' });
  });

  it('ignores unparseable persisted results', () => {
    expect(generateDocumentActivity.parsePersistedResult(null)).toBeUndefined();
  });
});
