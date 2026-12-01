import type { RootContent, Table } from 'mdast';

import { PLOT_LANGUAGE } from '@/utils/code-blocks';

import { collectInline, createParagraph, createRun, type InlineResult } from './pptx-inline';
import {
  BODY_FONT_SIZE,
  BODY_HEIGHT,
  BODY_Y,
  CODE_FONT,
  CODE_FONT_SIZE,
  estimateLines,
  HEADING_FONT_SIZE,
  LINE_HEIGHT,
  paginate,
  PARAGRAPH_GAP,
  TABLE_FONT_SIZE,
} from './pptx-layout';
import { createListUnits } from './pptx-lists';
import { registerEquation } from './pptx-math';
import { BODY_FONT, BODY_WIDTH, HEADING_FONT, MARGIN_X } from './pptx-themes';
import type { BuildContext, RunStyle, Unit } from './pptx-types';
import { createImageUnit, createImageUnits, createTextUnit } from './pptx-units';

// Maps GFM tables to addTable rows; split by estimated height because we paginate ourselves.
function createTableUnits(table: Table, context: BuildContext): Unit[] {
  const { theme } = context;
  const columnCount = Math.max(1, ...table.children.map((row) => row.children.length));
  const columnWidth = BODY_WIDTH / columnCount;
  const rows = table.children.map((row, rowIndex) => {
    const cells = row.children.map((cell, columnIndex) => {
      // Runs keep inline formatting and formulas; PptxGenJS applies the cell options to each run.
      const inline: InlineResult = { runs: [], images: [] };
      collectInline(cell.children, {}, context, inline);
      const align = table.align?.[columnIndex] ?? undefined;
      return {
        text: inline.runs,
        plainText: inline.runs.map((run) => String(run.text)).join(''),
        options: {
          color: rowIndex === 0 ? theme.tableHeaderText : theme.text,
          ...(rowIndex === 0 ? { bold: true, fill: { color: theme.tableHeaderFill } } : {}),
          ...(align ? { align } : {}),
        },
      };
    });
    const lines = Math.max(
      1,
      ...cells.map(({ plainText }) => estimateLines(plainText, TABLE_FONT_SIZE, columnWidth - 0.2)),
    );
    return { cells, height: (lines * TABLE_FONT_SIZE * LINE_HEIGHT) / 72 + 0.2 };
  });

  const [header, ...body] = rows;
  if (header === undefined) {
    return [];
  }
  // Long tables continue on following slides with a repeated header row.
  const bodyPages = paginate(body, BODY_HEIGHT - header.height, (row) => row.height);
  const chunks =
    bodyPages.length === 0
      ? [[header]]
      : bodyPages.map((page) => [header, ...page.map(({ item }) => item)]);

  return chunks.map((chunkRows) => ({
    height: chunkRows.reduce((sum, row) => sum + row.height, 0),
    gapAfter: PARAGRAPH_GAP,
    render: (slide, y) => {
      slide.addTable(
        chunkRows.map((row) => row.cells.map(({ text, options }) => ({ text, options }))),
        {
          x: MARGIN_X,
          y: BODY_Y + y,
          w: BODY_WIDTH,
          colW: Array<number>(columnCount).fill(columnWidth),
          fontSize: TABLE_FONT_SIZE,
          fontFace: BODY_FONT,
          border: { type: 'solid', color: theme.border, pt: 1 },
          margin: 0.06,
          valign: 'middle',
        },
      );
    },
  }));
}

// Dispatches each Markdown block type to its PptxGenJS representation.
export function createBlockUnits(
  block: RootContent,
  context: BuildContext,
  quoteStyle = false,
): Unit[] {
  const style: RunStyle = quoteStyle ? { italic: true, color: context.theme.muted } : {};
  switch (block.type) {
    case 'paragraph': {
      const inline: InlineResult = { runs: [], images: [] };
      collectInline(block.children, style, context, inline);
      return [
        ...(inline.runs.some(({ text }) => String(text).trim() !== '')
          ? [createTextUnit([createParagraph(inline, BODY_FONT_SIZE)], context)]
          : []),
        ...createImageUnits(inline.images, context),
      ];
    }
    case 'heading': {
      const inline: InlineResult = { runs: [], images: [] };
      collectInline(
        block.children,
        { ...style, bold: true, color: context.theme.heading },
        context,
        inline,
      );
      return [
        createTextUnit([createParagraph(inline, HEADING_FONT_SIZE)], context, {
          fontFace: HEADING_FONT,
        }),
      ];
    }
    case 'list':
      return createListUnits(block, context, style);
    case 'table':
      return createTableUnits(block, context);
    case 'blockquote':
      return block.children.flatMap((child) => createBlockUnits(child, context, true));
    case 'code': {
      const plot = block.lang === PLOT_LANGUAGE ? context.plots.get(block.value) : undefined;
      if (plot !== undefined) {
        return [createImageUnit(plot)];
      }
      const paragraphs = block.value
        .split('\n')
        .map((line) =>
          createParagraph({ runs: [createRun(line, { code: true })], images: [] }, CODE_FONT_SIZE),
        );
      return [
        createTextUnit(paragraphs, context, {
          fill: context.theme.codeBackground,
          fontFace: CODE_FONT,
        }),
      ];
    }
    case 'math': {
      const inline: InlineResult = {
        runs: [createRun(registerEquation(context.equations, block.value, true), {})],
        images: [],
      };
      return [createTextUnit([createParagraph(inline, BODY_FONT_SIZE)], context)];
    }
    case 'html':
    case 'definition':
    case 'footnoteDefinition':
    case 'yaml':
    case 'thematicBreak':
      return [];
    default:
      return [];
  }
}
