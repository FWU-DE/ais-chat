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
import type { Root } from 'mdast';
import type { DocxOptions, RemarkDocxPlugin } from 'remark-docx';
import remarkDocx from 'remark-docx';
import { htmlPlugin } from 'remark-docx/plugins/html';
import { imagePlugin } from 'remark-docx/plugins/image';
import { latexPlugin } from 'remark-docx/plugins/latex';
import { shikiPlugin } from 'remark-docx/plugins/shiki';
import remarkGfm from 'remark-gfm';
import RemarkMathPlugin from 'remark-math-extended';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { SKIP, visit } from 'unist-util-visit';

import aiBadge from '@/assets/ai-badge.png';
import type { ConversationDownloadFile } from '@/components/chat/conversation-download-context';
import { GENERATED_IMAGE_FILE_ID_PATTERN } from '@/utils/chat/generated-image';
import { getCodeTitle } from '@/utils/code-blocks';
import {
  type DocumentImageReferences,
  getDocumentAttachmentReference,
  loadDocumentImage,
  mapDocumentAttachmentReference,
} from '@/utils/files/document-images';
import { isImageFile } from '@/utils/files/generic';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

import { remarkPlotImages } from './remark-plot-images';

// Preinstalled on Windows, macOS and iPadOS, and the font of the PDF export.
const DOCUMENT_FONT = 'Arial';
const PARAGRAPH_SPACER = '\u200B';
const TABLE_CELL_PADDING = 80;
const CODE_BLOCK_HORIZONTAL_PADDING = 160;
const CODE_BLOCK_VERTICAL_PADDING = 120;
const CODE_BLOCK_BACKGROUND = '011627';
const CODE_BLOCK_HEADER_BACKGROUND = 'F1F5F9';
const CODE_BLOCK_HEADER_TEXT_COLOR = '000000';
const TABLE_BORDER = {
  color: 'B7B7B7',
  size: 4,
  style: BorderStyle.SINGLE,
};

// encodeURI leaves parentheses untouched, but an unescaped ')' can end a Markdown image destination early.
function encodeMarkdownImageDestination(value: string) {
  return encodeURI(value).replaceAll('(', '%28').replaceAll(')', '%29');
}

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
                          rtl: undefined,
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

export type ConversationExportMessage = {
  id: string;
  role: string;
  content: string;
  images: Array<{ alt: string; url: string }>;
  imageReferences?: DocumentImageReferences;
};

export type ConversationExportBlock = {
  markdown: string;
  imageReferences?: DocumentImageReferences;
};

export type ConversationExport = {
  markdownBlocks: ConversationExportBlock[];
};

export function createConversationExportMessages({
  messages,
  fileMapping,
  imageUrl = (file) => `/api/files/${file.id}/scaled-image?width=200&height=320`,
  generatedImageUrl = (fileId) =>
    `/api/files/${encodeURIComponent(fileId)}/scaled-image?width=768&height=768`,
}: {
  messages: Array<
    Pick<ConversationExportMessage, 'id' | 'role' | 'content'> & {
      createdAt?: Date;
      generatedImageFileId?: string;
    }
  >;
  fileMapping: ReadonlyMap<string, ConversationDownloadFile[]>;
  imageUrl?: (file: ConversationDownloadFile) => string;
  generatedImageUrl?: (fileId: string) => string;
}): ConversationExportMessage[] {
  return messages.map((message) => {
    const files = fileMapping.get(message.id) ?? [];
    const generatedFileIds = new Set(
      files
        .filter((file) => GENERATED_IMAGE_FILE_ID_PATTERN.test(file.id) && isImageFile(file.name))
        .map((file) => file.id),
    );
    if (
      message.generatedImageFileId !== undefined &&
      GENERATED_IMAGE_FILE_ID_PATTERN.test(message.generatedImageFileId)
    ) {
      generatedFileIds.add(message.generatedImageFileId);
    }

    const imageReferences = new Map<string, string>();
    for (const fileId of generatedFileIds) {
      const file = files.find((candidate) => candidate.id === fileId);
      imageReferences.set(
        getDocumentAttachmentReference(fileId),
        file === undefined ? generatedImageUrl(fileId) : imageUrl(file),
      );
    }

    return {
      id: message.id,
      role: message.role,
      content: message.content,
      ...(imageReferences.size > 0 ? { imageReferences } : {}),
      images: files
        .filter((file) => isImageFile(file.name) && !generatedFileIds.has(file.id))
        .map((file) => ({ alt: file.name, url: imageUrl(file) })),
    };
  });
}

export function formatConversationExport({
  messages,
  createdAt,
  modelName,
  conversationTitle,
}: {
  messages: ConversationExportMessage[];
  createdAt: string;
  modelName: string;
  conversationTitle?: string;
}): ConversationExport {
  const formattedDate = new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Berlin',
  }).format(new Date(createdAt));
  const markdownBlocks: ConversationExport['markdownBlocks'] = [];

  if (conversationTitle !== undefined) {
    markdownBlocks.push({ markdown: `# Konversation: ${conversationTitle}` });
  }
  markdownBlocks.push({ markdown: `Erstellt am: ${formattedDate}` });

  for (const { role, content, images, imageReferences } of messages) {
    markdownBlocks.push({ markdown: PARAGRAPH_SPACER });
    const messageHeading = role === 'user' ? 'Nutzer/in' : 'AIS.chat';
    markdownBlocks.push({ markdown: `### ${messageHeading}:` });
    markdownBlocks.push({
      markdown: content,
      ...(imageReferences === undefined ? {} : { imageReferences }),
    });
    markdownBlocks.push(
      ...images.map(({ alt, url }) => ({
        markdown: `![${alt}](${encodeMarkdownImageDestination(url)})`,
      })),
    );
  }

  markdownBlocks.push(
    { markdown: PARAGRAPH_SPACER },
    { markdown: PARAGRAPH_SPACER },
    { markdown: `#### Generiert von AIS.chat unter Nutzung von ${modelName}` },
  );

  return { markdownBlocks };
}

function createDocxOptions(imageReferences: DocumentImageReferences): DocxOptions {
  const loadImage = async (reference: string) => {
    // Rendered plots are embedded as data urls and must not be downscaled.
    if (reference.startsWith('data:')) {
      return (await fetch(reference)).arrayBuffer();
    }
    const resolvedReference = imageReferences.get(reference) ?? reference;
    if (/^\/api\/files\/file_generated_[A-Za-z0-9_-]+\/scaled-image\?/.test(resolvedReference)) {
      const badgeImage = await bakeAiBadge(resolvedReference, aiBadge.src);
      const badgeImageUrl = URL.createObjectURL(badgeImage);
      try {
        return (await loadDocumentImage(badgeImageUrl)).data;
      } finally {
        URL.revokeObjectURL(badgeImageUrl);
      }
    }
    return (await loadDocumentImage(resolvedReference)).data;
  };
  return {
    plugins: [
      htmlPlugin(),
      latexPlugin(),
      imagePlugin({ load: loadImage }),
      paddedCodeBlockPlugin,
      styledBlocksPlugin,
    ],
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
        title: { run: { font: DOCUMENT_FONT, bold: true, size: 40 } },
        heading1: { run: { font: DOCUMENT_FONT, bold: true, size: 28 } },
        heading2: {
          run: { font: DOCUMENT_FONT, bold: true, size: 22 },
        },
        heading3: {
          run: { font: DOCUMENT_FONT, size: 18, bold: false, italics: true, color: '666666' },
        },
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

type MarkdownToDocxOptions = {
  imageReferences?: DocumentImageReferences;
};

export async function markdownToDocxBlob(
  exportDocument: ConversationExport,
  options?: MarkdownToDocxOptions,
): Promise<Blob> {
  const documentImageReferences = options?.imageReferences ?? new Map<string, string>();
  const processor = unified()
    .use(remarkParse)
    .use(RemarkMathPlugin)
    .use(remarkGfm)
    .use(remarkPlotImages)
    .use(remarkDocx, createDocxOptions(documentImageReferences));
  const roots = exportDocument.markdownBlocks.map((block) => {
    const root = processor.parse(block.markdown) as Root;
    const authorizedReferences = new Map(documentImageReferences);
    for (const [reference, url] of block.imageReferences ?? []) {
      authorizedReferences.set(reference, url);
    }
    visit(root, (node, index, parent) => {
      if (index === undefined || parent === undefined) {
        return;
      }
      const url = 'url' in node && typeof node.url === 'string' ? node.url : undefined;
      if (!url?.startsWith('attachment://')) {
        return;
      }
      const mappedUrl = mapDocumentAttachmentReference(url, authorizedReferences);
      if (mappedUrl === undefined) {
        // The next sibling moves into this index, so continue from here instead of skipping it.
        parent.children.splice(index, 1);
        return [SKIP, index];
      } else if ('url' in node) {
        node.url = mappedUrl;
      }
    });
    return root;
  });
  const processedRoots = await Promise.all(
    roots.map(async (root) => (await processor.run(root)) as Root),
  );
  const combinedRoot: Root = {
    type: 'root',
    children: processedRoots.flatMap((root) => root.children),
  };
  // Word needs a paragraph after a trailing table, otherwise it reports unreadable content.
  if (combinedRoot.children.at(-1)?.type === 'table') {
    combinedRoot.children.push({
      type: 'paragraph',
      children: [{ type: 'text', value: PARAGRAPH_SPACER }],
    });
  }
  const arrayBuffer = await processor.stringify(combinedRoot);

  return new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
