import { BODY_WIDTH, SLIDE_HEIGHT } from './pptx-themes';
import type { Paragraph } from './pptx-types';

// LAYOUT_WIDE is 13.33 x 7.5 inches. All measures below are inches.
export const BODY_Y = 1.5;
export const BODY_HEIGHT = SLIDE_HEIGHT - BODY_Y - 0.6;
export const MAX_IMAGE_HEIGHT = 4.5;

export const BODY_FONT_SIZE = 20;
export const CODE_FONT_SIZE = 14;
export const TABLE_FONT_SIZE = 14;
export const HEADING_FONT_SIZE = 22;
export const LINE_HEIGHT = 1.2;
export const AVERAGE_CHARACTER_WIDTH = 0.5;
export const PARAGRAPH_GAP = 0.15;
export const LIST_ITEM_GAP = 0.05;
export const NESTED_INDENT = 0.4;
export const BOX_PADDING = 0.1;

export const CODE_FONT = 'Courier New';

// PptxGenJS has no text flow, so we estimate the wrapped line count to know how much space a block needs.
export function estimateLines(text: string, fontSize: number, width: number) {
  const charactersPerLine = Math.max(
    1,
    Math.floor((width * 72) / (fontSize * AVERAGE_CHARACTER_WIDTH)),
  );
  return text
    .split('\n')
    .reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / charactersPerLine)), 0);
}

// Text box height from the estimated lines; needed to stack blocks and move overflow to a continuation slide.
export function estimateTextHeight(paragraphs: Paragraph[], width: number) {
  return (
    paragraphs.reduce(
      (height, { text, level, fontSize }) =>
        height +
        (estimateLines(text, fontSize, width - level * NESTED_INDENT - NESTED_INDENT) *
          fontSize *
          LINE_HEIGHT) /
          72,
      0,
    ) +
    2 * BOX_PADDING
  );
}

// PptxGenJS has no page flow: stacks items top to bottom and starts a new page when the next one does not fit.
export function paginate<T>(
  items: readonly T[],
  maxHeight: number,
  getHeight: (item: T) => number,
  getGap: (item: T) => number = () => 0,
): { item: T; y: number }[][] {
  const pages: { item: T; y: number }[][] = [];
  let page: { item: T; y: number }[] = [];
  let y = 0;
  for (const item of items) {
    if (page.length > 0 && y + getHeight(item) > maxHeight) {
      pages.push(page);
      page = [];
      y = 0;
    }
    page.push({ item, y });
    y += getHeight(item) + getGap(item);
  }
  if (page.length > 0) {
    pages.push(page);
  }
  return pages;
}

// PptxGenJS places images at fixed sizes, so we scale them proportionally into the body area ourselves.
export function fitImage({ width, height }: { width: number; height: number }) {
  const scale = Math.min(BODY_WIDTH / width, MAX_IMAGE_HEIGHT / height);
  return { width: width * scale, height: height * scale };
}
