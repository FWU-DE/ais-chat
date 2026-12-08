import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  bakeAiBadgeMock,
  loadDocumentImageMock,
  renderPlotImageMock,
  waitForPlotActivationMock,
  activateLivePlotsMock,
  restoreMock,
} = vi.hoisted(() => ({
  bakeAiBadgeMock: vi.fn(),
  loadDocumentImageMock: vi.fn(),
  renderPlotImageMock: vi.fn(),
  waitForPlotActivationMock: vi.fn(),
  activateLivePlotsMock: vi.fn(),
  restoreMock: vi.fn(),
}));

vi.mock('./plot-image', () => ({
  renderPlotImage: renderPlotImageMock,
  waitForPlotActivation: waitForPlotActivationMock,
}));
vi.mock('@/components/chat/plot/live-plots', () => ({
  activateLivePlots: activateLivePlotsMock,
}));
vi.mock('@/utils/files/document-images', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/files/document-images')>()),
  loadDocumentImage: loadDocumentImageMock,
}));
vi.mock('@/utils/images/bake-ai-badge', () => ({ bakeAiBadge: bakeAiBadgeMock }));

import aiBadge from '@/assets/ai-badge.png';
import { getDocumentAttachmentReference } from '@/utils/files/document-images';

const { markdownToDocxBlob } = await import('./markdown-docx');
const tinyPng = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  ),
  (char) => char.charCodeAt(0),
).buffer;

async function convert(markdown: string[]) {
  const blob = await markdownToDocxBlob({ markdownBlocks: markdown.map((m) => ({ markdown: m })) });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { blob, bytes };
}

describe('markdownToDocxBlob', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activateLivePlotsMock.mockReturnValue(restoreMock);
    waitForPlotActivationMock.mockResolvedValue(undefined);
    bakeAiBadgeMock.mockResolvedValue(new Blob(['watermarked'], { type: 'image/png' }));
    loadDocumentImageMock.mockResolvedValue({ data: tinyPng });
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

  it('keeps resolving images that directly follow an unmapped attachment reference', async () => {
    const fileId = 'file_generated_after_unmapped';
    const reference = getDocumentAttachmentReference(fileId);
    const imageUrl = `/api/files/${fileId}/scaled-image?width=768&height=768`;

    await markdownToDocxBlob({
      markdownBlocks: [
        {
          markdown: `![Missing](attachment://file_uploaded_gone)![Mapped](${reference})`,
          imageReferences: new Map([[reference, imageUrl]]),
        },
      ],
    });

    expect(bakeAiBadgeMock).toHaveBeenCalledWith(imageUrl, aiBadge.src);
  });

  it('embeds generated images using the shared AI badge asset', async () => {
    const fileId = 'file_generated_docx';
    const sourceUrl = `/api/files/${fileId}/scaled-image?width=768&height=768`;
    const badgeBlobUrl = 'blob:watermarked-generated-image';
    vi.spyOn(URL, 'createObjectURL').mockReturnValue(badgeBlobUrl);
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    await markdownToDocxBlob({
      markdownBlocks: [
        {
          markdown: `![Boat](${getDocumentAttachmentReference(fileId)}) ![External](https://example.com/external.png)`,
          imageReferences: new Map([[getDocumentAttachmentReference(fileId), sourceUrl]]),
        },
      ],
    });

    expect(bakeAiBadgeMock).toHaveBeenCalledWith(sourceUrl, aiBadge.src);
    expect(loadDocumentImageMock).toHaveBeenCalledWith(badgeBlobUrl);
    expect(loadDocumentImageMock).toHaveBeenCalledWith('https://example.com/external.png');
    expect(revokeObjectURL).toHaveBeenCalledWith(badgeBlobUrl);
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
});
