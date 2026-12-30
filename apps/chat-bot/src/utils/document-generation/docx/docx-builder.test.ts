import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type ConversationExport,
  formatConversationExport,
} from '../conversation-export/conversation-export';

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

import { loadDocumentImage } from '@shared/document-generation/document-images';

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

function extractXmlText(xml: string) {
  return (xml.match(/>([^<]*)</g) ?? []).map((segment) => segment.slice(1, -1)).join('');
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

    const archive = await JSZip.loadAsync(bytes);
    const xml = await archive.file('word/document.xml')!.async('string');
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('<w:numPr>');
    expect(xml).toContain('beispiel.ts');
    expect(extractXmlText(xml)).toContain('const x = 1;');
    expect(xml).toContain('ohne Sprache');
    expect(xml).toContain('<m:oMath');
    expect(xml).toContain('<w:br/>');
    expect(xml).toContain('<w:pBdr>');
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
    expect(extractXmlText(xml)).toContain('Arbeitsauftrag');
    // Word reports unreadable content when a table cell ends with a nested table.
    expect(xml).not.toMatch(/<\/w:tbl>\s*<\/w:tc>/);
  });

  it('styles headings by markdown depth in black', async () => {
    const { bytes } = await convert(['# A\n\n## B\n\n### C\n\n#### D']);
    const archive = await JSZip.loadAsync(bytes);
    const xml = await archive.file('word/document.xml')!.async('string');
    const styles = await archive.file('word/styles.xml')!.async('string');
    const styleOf = (id: string) =>
      styles.match(new RegExp(`w:styleId="${id}"[^]*?</w:style>`))![0];

    expect(xml).toContain('<w:pStyle w:val="Heading3"/>');
    expect(styles).not.toMatch(/w:val="(2E74B5|1F4D78)"/);
    expect(styleOf('Heading1')).toMatch(/<w:sz w:val="40"\/>/);
    expect(styleOf('Heading2')).toMatch(/<w:sz w:val="28"\/>/);
    expect(styleOf('Heading3')).toMatch(/<w:b\/>[^]*?<w:sz w:val="22"\/>/);
    expect(styleOf('Heading3')).toContain('<w:color w:val="000000"/>');
    expect(styleOf('Heading4')).toContain('<w:i/>');
  });

  it('keeps regular blockquotes as indented paragraphs', async () => {
    const { bytes } = await convert(['> Zitat']);
    const archive = await JSZip.loadAsync(bytes);
    const xml = await archive.file('word/document.xml')!.async('string');
    const styles = await archive.file('word/styles.xml')!.async('string');

    expect(xml).not.toContain('w:fill="E3EEFB"');
    expect(xml).toContain('<w:pStyle w:val="Quote"/>');
    expect(styles).toMatch(/w:styleId="Quote"[^]*?<w:ind w:left="720" w:right="720"/);
  });

  function mockDocumentImage() {
    const pngBytes = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      ),
      (char) => char.charCodeAt(0),
    );
    vi.mocked(loadDocumentImage).mockResolvedValue({
      data: pngBytes.buffer,
      mimeType: 'image/png',
      width: 1,
      height: 1,
    });
  }

  it('loads only the marked image referenced in the answer', async () => {
    mockDocumentImage();
    const markedImage = vi.fn();
    const unusedImage = vi.fn();
    const imageReferences = new Map([
      ['attachment://file_abc', markedImage],
      ['attachment://unused', unusedImage],
    ]);

    const blob = await markdownToDocxBlob({
      markdownBlocks: [{ markdown: '![](attachment://file_abc)', imageReferences }],
    });

    expect(blob.size).toBeGreaterThan(0);
    expect(loadDocumentImage).toHaveBeenCalledExactlyOnceWith(markedImage);
  });

  it('keeps uploads under user messages and resolves conversation images inline only in answers', async () => {
    mockDocumentImage();
    const { markdownBlocks } = formatConversationExport({
      createdAt: '2026-01-01',
      modelName: 'Modell',
      messages: [
        { id: 'user', role: 'user', content: '![hidden](attachment://photo)' },
        { id: 'one', role: 'assistant', content: '![A](attachment://a)' },
        {
          id: 'two',
          role: 'assistant',
          content:
            '![old][previous]![B](attachment://b)![upload](attachment://photo)' +
            '![external](https://example.com/image.png)' +
            '![invalid](attachment://notes)![missing](attachment://unknown)\n\n[previous]: attachment://a',
        },
      ],
      fileMapping: new Map([
        [
          'user',
          [
            { id: 'photo', name: 'Foto.png' },
            { id: 'notes', name: 'Notes.pdf' },
          ],
        ],
        ['one', [{ id: 'a', name: 'A.png', metadata: { generatedImage: true } }]],
        ['two', [{ id: 'b', name: 'B.png', metadata: { generatedImage: true } }]],
      ]),
    });
    const xml = await convertToDocumentXml(markdownBlocks);
    expect(xml.match(/descr="[^"]+"/g)).toEqual([
      'descr="Foto.png"',
      'descr="A"',
      'descr="old"',
      'descr="B"',
      'descr="upload"',
      'descr="external"',
    ]);
    expect(loadDocumentImage).toHaveBeenCalledWith('https://example.com/image.png');
  });

  it('resolves reused image and link labels within each message', async () => {
    const summerPng =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMQ2SIJAAHBAOItTYOYAAAAAElFTkSuQmCC';
    const autumnPng =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4NlEZAAP7AZv9Zw/QAAAAAElFTkSuQmCC';
    const { bytes } = await convert([
      `![Sommer][bild] [Quelle][seite]\n\n[bild]: data:image/png;base64,${summerPng}\n[seite]: https://example.org/summer`,
      `![Herbst][bild] [Quelle][seite]\n\n[bild]: data:image/png;base64,${autumnPng}\n[seite]: https://example.org/autumn`,
    ]);

    const archive = await JSZip.loadAsync(bytes);
    const images = await Promise.all(
      archive.file(/^word\/media\/.+\.png$/).map((file) => file.async('base64')),
    );
    expect(images.sort()).toEqual([summerPng, autumnPng].sort());
    const links = await archive.file('word/_rels/document.xml.rels')!.async('string');
    expect(links).toContain('https://example.org/summer');
    expect(links).toContain('https://example.org/autumn');
  });

  it('keeps text and other images when a generated image fails to load', async () => {
    mockDocumentImage();
    vi.mocked(loadDocumentImage).mockRejectedValueOnce(new Error('Failed to stamp image'));
    const imageReferences = new Map([['attachment://picture', vi.fn()]]);
    const xml = await convertToDocumentXml([
      { markdown: 'Wald ![Baum](attachment://picture) ![See](/lake.png)', imageReferences },
    ]);

    expect(xml).toContain('Wald');
    expect(xml.match(/descr="[^"]+"/g)).toEqual(['descr="See"']);
  });
});
