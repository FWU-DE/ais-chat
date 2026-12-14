import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ConversationExport } from '../conversation-export/conversation-export';

const { renderPlotImageMock, waitForPlotActivationMock, activateLivePlotsMock, restoreMock } =
  vi.hoisted(() => ({
    renderPlotImageMock: vi.fn(),
    waitForPlotActivationMock: vi.fn(),
    activateLivePlotsMock: vi.fn(),
    restoreMock: vi.fn(),
  }));

vi.mock('../document-plots/plot-image', () => ({
  renderPlotImage: renderPlotImageMock,
  waitForPlotActivation: waitForPlotActivationMock,
}));
vi.mock('@/components/chat/plot/live-plots', () => ({
  activateLivePlots: activateLivePlotsMock,
}));
vi.mock('@shared/document-generation/document-images', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/document-generation/document-images')>()),
  loadDocumentImage: vi.fn(),
}));

const { markdownToDocxBlob } = await import('./docx-builder');

async function convert(markdown: string[]) {
  const blob = await markdownToDocxBlob({ markdownBlocks: markdown.map((m) => ({ markdown: m })) });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { blob, bytes };
}

async function convertToDocumentXml(markdownBlocks: ConversationExport['markdownBlocks']) {
  const blob = await markdownToDocxBlob({ markdownBlocks });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return zip.file('word/document.xml')!.async('string');
}

describe('markdownToDocxBlob', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activateLivePlotsMock.mockReturnValue(restoreMock);
    waitForPlotActivationMock.mockResolvedValue(undefined);
  });

  it('creates a docx archive with the word mime type', async () => {
    const { blob, bytes } = await convert(['# Titel\n\nEin Absatz mit **fett**.']);

    expect(blob.type).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(String.fromCharCode(bytes[0]!, bytes[1]!)).toBe('PK');
  });

  it('renders tables, lists, code blocks, math, html breaks and thematic breaks', async () => {
    const { bytes } = await convert([
      '| A | B |\n| --- | --- |\n| 1 | 2 |',
      '1. eins\n2. zwei\n\n- [x] erledigt\n- [ ] offen',
      '```ts title="beispiel.ts"\nconst x = 1;\n```',
      '```\nohne Sprache\n```',
      'Formel $a^2 + b^2 = c^2$\n\n$$\\frac{1}{2}$$',
      'Zeile<br>Umbruch',
      '---',
      '→ ☐ ☑ Sonderzeichen',
    ]);

    expect(bytes.length).toBeGreaterThan(0);
  });

  it('does not activate plots when the document has none', async () => {
    await convert(['Nur Text']);

    expect(activateLivePlotsMock).not.toHaveBeenCalled();
    expect(waitForPlotActivationMock).not.toHaveBeenCalled();
  });

  it('renders valid plot blocks as images and restores live plots', async () => {
    renderPlotImageMock.mockResolvedValue(undefined);

    await convert(['```jsxgraph-json\n{"elements":[["point",[0,0]]]}\n```']);

    expect(activateLivePlotsMock).toHaveBeenCalledTimes(1);
    expect(waitForPlotActivationMock).toHaveBeenCalledTimes(1);
    expect(renderPlotImageMock).toHaveBeenCalledTimes(1);
    expect(restoreMock).toHaveBeenCalledTimes(1);
  });

  it('renders a plot image into the document', async () => {
    const pngBytes = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      ),
      (char) => char.charCodeAt(0),
    );
    renderPlotImageMock.mockResolvedValue({ data: pngBytes, width: 1, height: 1 });

    const { bytes } = await convert(['```jsxgraph-json\n{"elements":[["point",[0,0]]]}\n```']);

    expect(bytes.length).toBeGreaterThan(0);
    expect(restoreMock).toHaveBeenCalledTimes(1);
  });

  it('restores live plots even when conversion fails', async () => {
    waitForPlotActivationMock.mockRejectedValue(new Error('boom'));

    await expect(
      convert(['```jsxgraph-json\n{"elements":[["point",[0,0]]]}\n```']),
    ).rejects.toThrow('boom');
    expect(restoreMock).toHaveBeenCalledTimes(1);
  });

  it('keeps invalid plot blocks as code without activating plots', async () => {
    await convert(['```jsxgraph-json\n{not json\n```']);

    expect(activateLivePlotsMock).not.toHaveBeenCalled();
  });

  it('renders highlighted blocks as a shaded cell that ends with a paragraph', async () => {
    const xml = await convertToDocumentXml([
      { markdown: 'Arbeitsauftrag\n\n```ts\nconst x = 1;\n```', highlighted: true },
    ]);

    expect(xml).toContain('w:fill="E3EEFB"');
    expect(xml.replace(/<[^>]+>/g, '')).toContain('Arbeitsauftrag');
    // Word reports unreadable content when a table cell ends with a nested table.
    expect(xml).not.toMatch(/<\/w:tbl>\s*<\/w:tc>/);
  });

  it('keeps regular blockquotes as indented paragraphs', async () => {
    const xml = await convertToDocumentXml([{ markdown: '> Zitat' }]);

    expect(xml).not.toContain('w:fill="E3EEFB"');
    expect(xml).toMatch(/<w:ind w:left="\d+"/);
  });
});
