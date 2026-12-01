import type { List, ListItem } from 'mdast';

import {
  collectInline,
  createParagraph,
  createRun,
  type InlineResult,
  toPlainText,
} from './pptx-inline';
import { BODY_FONT_SIZE, LIST_ITEM_GAP, PARAGRAPH_GAP } from './pptx-layout';
import type { BuildContext, Paragraph, Unit } from './pptx-types';
import { createImageUnits, createTextUnit } from './pptx-units';

// PptxGenJS has no list structure, only per-paragraph bullet options: maps list items to bullet paragraphs.
function createListParagraphs(
  list: List,
  level: number,
  context: BuildContext,
  images: string[],
  firstIndex = 0,
  count = list.children.length,
) {
  const start = list.start ?? 1;
  return list.children.slice(firstIndex, firstIndex + count).flatMap((item, offset) => {
    const bullet: Paragraph['bullet'] = list.ordered
      ? {
          type: 'number',
          ...(start + firstIndex + offset === 1
            ? {}
            : { numberStartAt: start + firstIndex + offset }),
        }
      : true;
    return createListItemParagraphs(item, bullet, level, context, images);
  });
}

// Flattens one list item with its nested lists into paragraphs; only the first text of an item carries the bullet.
function createListItemParagraphs(
  item: ListItem,
  bullet: Paragraph['bullet'],
  level: number,
  context: BuildContext,
  images: string[],
): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  let isFirstText = true;
  for (const child of item.children) {
    if (child.type === 'list') {
      paragraphs.push(...createListParagraphs(child, level + 1, context, images));
      continue;
    }
    const inline: InlineResult = { runs: [], images };
    if (child.type === 'paragraph') {
      collectInline(child.children, {}, context, inline);
    } else {
      inline.runs.push(createRun(toPlainText(child), {}));
    }
    if (inline.runs.length === 0) {
      continue;
    }
    paragraphs.push(
      createParagraph(inline, BODY_FONT_SIZE, level, isFirstText ? bullet : undefined),
    );
    isFirstText = false;
  }
  return paragraphs;
}

// One unit per list item, so a long list can continue on the next slide between items.
export function createListUnits(list: List, context: BuildContext, quoteStyle: boolean): Unit[] {
  const units: Unit[] = [];
  list.children.forEach((_, index) => {
    const images: string[] = [];
    const paragraphs = createListParagraphs(list, 0, context, images, index, 1);
    if (quoteStyle) {
      paragraphs.forEach((paragraph) => {
        paragraph.runs = paragraph.runs.map((run) => ({
          ...run,
          options: { ...run.options, italic: true, color: context.theme.muted },
        }));
      });
    }
    const isLast = index === list.children.length - 1;
    if (paragraphs.length > 0) {
      units.push(
        createTextUnit(paragraphs, context, { gapAfter: isLast ? PARAGRAPH_GAP : LIST_ITEM_GAP }),
      );
    }
    units.push(...createImageUnits(images, context));
  });
  return units;
}
