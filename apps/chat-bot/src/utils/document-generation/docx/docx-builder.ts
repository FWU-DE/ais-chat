import {
  type DocumentImageReferences,
  type DocumentImageSource,
  loadDocumentImage,
  prepareDocumentBlock,
} from '@shared/document-generation/document-images';
import { createMarkdownProcessor } from '@shared/markdown';
import { getCodeTitle } from '@shared/plot/code-block-meta';
import type { ParagraphChild } from 'docx';
import {
  AlignmentType,
  BorderStyle,
  Paragraph,
  ShadingType,
  Table,
  TableBorders,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { Blockquote, Root, RootContent } from 'mdast';
import type { DocxOptions, RemarkDocxPlugin } from 'remark-docx';
import remarkDocx from 'remark-docx';
import { shikiPlugin } from 'remark-docx/plugins/shiki';

import {
  type ConversationExport,
  PARAGRAPH_SPACER,
} from '../conversation-export/conversation-export';
import { remarkPlotImages } from '../document-plots/plot-image-plugin';

// Preinstalled on Windows, macOS and iPadOS, and the font of the PDF export.
const DOCUMENT_FONT = 'Arial';
const HEADING_COLOR = '000000';
const TABLE_CELL_PADDING = 80;
const CODE_BLOCK_HORIZONTAL_PADDING = 160;
const CODE_BLOCK_VERTICAL_PADDING = 120;
const CODE_BLOCK_BACKGROUND = '011627';
const CODE_BLOCK_HEADER_BACKGROUND = 'F1F5F9';
const CODE_BLOCK_HEADER_TEXT_COLOR = '000000';
const HIGHLIGHTED_BLOCK_BACKGROUND = 'E3EEFB';
const HIGHLIGHTED_BLOCK_PADDING = 160;
const HIGHLIGHTED_BLOCK_DATA_KEY = 'aisHighlighted';
const TABLE_BORDER = {
  color: 'B7B7B7',
  size: 4,
  style: BorderStyle.SINGLE,
};

const paddedCodeBlockPlugin: RemarkDocxPlugin = (() => {
  const highlightCodeBlocks = shikiPlugin({ theme: 'night-owl' });

  return async (pluginContext) => {
    const { code } = await highlightCodeBlocks(pluginContext);

    return {
      code: (node, context) => {
        const highlightedCode = code?.(node, context);
        const paragraphs = (
          Array.isArray(highlightedCode) ? highlightedCode : [highlightedCode]
        ).filter((child): child is Paragraph => child instanceof Paragraph);

        if (paragraphs.length === 0) {
          return null;
        }

        return new Table({
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: [node.lang, getCodeTitle(node.meta)].filter(Boolean).join(' – '),
                          color: CODE_BLOCK_HEADER_TEXT_COLOR,
                          size: 22,
                        }),
                      ],
                    }),
                  ],
                  margins: {
                    top: TABLE_CELL_PADDING,
                    bottom: TABLE_CELL_PADDING,
                    left: CODE_BLOCK_HORIZONTAL_PADDING,
                    right: CODE_BLOCK_HORIZONTAL_PADDING,
                  },
                  shading: {
                    type: ShadingType.CLEAR,
                    color: 'auto',
                    fill: CODE_BLOCK_HEADER_BACKGROUND,
                  },
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  children: paragraphs,
                  margins: {
                    top: CODE_BLOCK_VERTICAL_PADDING,
                    bottom: CODE_BLOCK_VERTICAL_PADDING,
                    left: CODE_BLOCK_HORIZONTAL_PADDING,
                    right: CODE_BLOCK_HORIZONTAL_PADDING,
                  },
                  shading: {
                    type: ShadingType.CLEAR,
                    color: 'auto',
                    fill: CODE_BLOCK_BACKGROUND,
                  },
                }),
              ],
            }),
          ],
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: TableBorders.NONE,
        });
      },
    };
  };
})();

function isHighlightedBlock(node: Blockquote) {
  return (node.data as Record<string, unknown> | undefined)?.[HIGHLIGHTED_BLOCK_DATA_KEY] === true;
}

// Renders marked blockquotes as shaded boxes; returning null falls back to remark-docx's default quote.
const highlightedBlockPlugin: RemarkDocxPlugin = async () => ({
  blockquote: (node, context) => {
    if (!isHighlightedBlock(node)) {
      return null;
    }

    const cellChildren = context
      .render(node.children, context)
      .filter(
        (child): child is Paragraph | Table => child instanceof Paragraph || child instanceof Table,
      );
    // Word requires every table cell to end with a paragraph, e.g. when the block ends with a code block.
    if (!(cellChildren.at(-1) instanceof Paragraph)) {
      cellChildren.push(new Paragraph({}));
    }

    return new Table({
      rows: [
        new TableRow({
          children: [
            new TableCell({
              children: cellChildren,
              margins: {
                top: HIGHLIGHTED_BLOCK_PADDING,
                bottom: HIGHLIGHTED_BLOCK_PADDING,
                left: HIGHLIGHTED_BLOCK_PADDING,
                right: HIGHLIGHTED_BLOCK_PADDING,
              },
              shading: {
                type: ShadingType.CLEAR,
                color: 'auto',
                fill: HIGHLIGHTED_BLOCK_BACKGROUND,
              },
            }),
          ],
        }),
      ],
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TableBorders.NONE,
    });
  },
});

const styledBlocksPlugin: RemarkDocxPlugin = async () => ({
  thematicBreak: () =>
    new Paragraph({
      border: {
        bottom: {
          color: 'D9E1E8',
          size: 4,
          space: 1,
          style: BorderStyle.SINGLE,
        },
      },
      spacing: { before: 120, after: 120 },
    }),
  table: ({ children, align }, context) => {
    const columnCount = children[0]?.children.length ?? 1;
    const columnWidth = context.width / columnCount;
    const textAlign = align?.map((alignment) => {
      if (alignment === 'center') return AlignmentType.CENTER;
      if (alignment === 'right') return AlignmentType.RIGHT;
      return AlignmentType.LEFT;
    });

    return new Table({
      columnWidths: Array.from({ length: columnCount }, () => columnWidth),
      rows: children.map(
        (row) =>
          new TableRow({
            children: row.children.map(
              (cell, index) =>
                new TableCell({
                  width: { size: columnWidth, type: WidthType.DXA },
                  children: [
                    new Paragraph({
                      alignment: textAlign?.[index] ?? AlignmentType.LEFT,
                      children: context
                        .render(cell.children, {
                          ...context,
                          direction: undefined,
                        })
                        .filter(
                          (child): child is ParagraphChild =>
                            !(
                              child instanceof Paragraph ||
                              child instanceof Table ||
                              child instanceof TableOfContents
                            ),
                        ),
                    }),
                  ],
                }),
            ),
          }),
      ),
      width: { size: 100, type: WidthType.PERCENTAGE },
      alignment: AlignmentType.CENTER,
      style: 'TableGrid',
      borders: {
        top: TABLE_BORDER,
        bottom: TABLE_BORDER,
        left: TABLE_BORDER,
        right: TABLE_BORDER,
        insideHorizontal: TABLE_BORDER,
        insideVertical: TABLE_BORDER,
      },
      margins: {
        top: TABLE_CELL_PADDING,
        bottom: TABLE_CELL_PADDING,
        left: TABLE_CELL_PADDING,
        right: TABLE_CELL_PADDING,
      },
    });
  },
});

function createDocxOptions(imageReferences: DocumentImageReferences): DocxOptions {
  const loadImage = async (reference: string) => {
    // Rendered plots are embedded as data urls and must not be downscaled.
    if (reference.startsWith('data:')) {
      return (await fetch(reference)).arrayBuffer();
    }
    return (await loadDocumentImage(imageReferences.get(reference) ?? reference)).data;
  };

  return {
    image: { load: loadImage },
    plugins: [paddedCodeBlockPlugin, styledBlocksPlugin, highlightedBlockPlugin],
    spacing: 80,
    thematicBreak: 'line',
    orderedListFormat: [
      { format: 'DECIMAL', text: '%1.' },
      { format: 'DECIMAL', text: '%2.' },
      { format: 'DECIMAL', text: '%3.' },
      { format: 'DECIMAL', text: '%4.' },
    ],
    styles: {
      default: {
        document: {
          run: { font: DOCUMENT_FONT, size: 22 },
        },
        // remark-docx merges these over its blue defaults
        heading1: { run: { font: DOCUMENT_FONT, bold: true, size: 40, color: HEADING_COLOR } },
        heading2: { run: { font: DOCUMENT_FONT, bold: true, size: 28, color: HEADING_COLOR } },
        heading3: { run: { font: DOCUMENT_FONT, bold: true, size: 22, color: HEADING_COLOR } },
        heading4: {
          run: { font: DOCUMENT_FONT, size: 18, bold: false, italics: true, color: '666666' },
        },
        heading5: { run: { font: DOCUMENT_FONT, size: 22, italics: true, color: HEADING_COLOR } },
        heading6: { run: { font: DOCUMENT_FONT, size: 22, color: HEADING_COLOR } },
        listParagraph: { run: { font: DOCUMENT_FONT, size: 22 } },
      },
      characterStyles: [
        {
          id: 'Hyperlink',
          name: 'Hyperlink',
          run: { color: '2F80ED', size: 22 },
        },
      ],
    },
  };
}

export async function markdownToDocxBlob(exportDocument: ConversationExport): Promise<Blob> {
  const documentImages = new Map<string, DocumentImageSource>();
  const processor = createMarkdownProcessor()
    .use(remarkPlotImages)
    .use(remarkDocx, createDocxOptions(documentImages));
  const parsedRoots = exportDocument.markdownBlocks.map(
    ({ markdown, imageReferences }, blockIndex) => {
      const root = processor.parse(markdown) as Root;
      prepareDocumentBlock(root, { blockIndex, allowedImages: imageReferences, documentImages });
      return root;
    },
  );
  const combinedRoot: Root = {
    type: 'root',
    children: parsedRoots.flatMap((root, index): RootContent[] => {
      if (!exportDocument.markdownBlocks[index]?.highlighted) {
        return root.children;
      }
      const highlightedBlock: Blockquote = {
        type: 'blockquote',
        children: root.children as Blockquote['children'],
        data: { [HIGHLIGHTED_BLOCK_DATA_KEY]: true } as Blockquote['data'],
      };
      return [highlightedBlock];
    }),
  };
  // Word needs a paragraph after a trailing table, otherwise it reports unreadable content.
  if (combinedRoot.children.at(-1)?.type === 'table') {
    combinedRoot.children.push({
      type: 'paragraph',
      children: [{ type: 'text', value: PARAGRAPH_SPACER }],
    });
  }
  // remark-docx builds the binary in its transformer and stringify reads it back from the same file.
  const file = { data: {} };
  const renderedRoot = (await processor.run(combinedRoot, file)) as Root;
  const bytes = await processor.stringify(renderedRoot, file);

  return new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
