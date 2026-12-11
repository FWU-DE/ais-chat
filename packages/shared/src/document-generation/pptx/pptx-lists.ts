import type { List, ListItem } from 'mdast';

import {
  collectInline,
  createParagraph,
  createRun,
  type InlineResult,
  toPlainText,
} from './pptx-inline';
import { BODY_FONT_SIZE, LIST_ITEM_GAP, PARAGRAPH_GAP } from './pptx-layout';
import type { BuildContext, Paragraph, RunStyle, Unit } from './pptx-types';
import { createImageUnits, createTextUnit } from './pptx-units';

// PptxGenJS has no list structure, only per-paragraph bullet options.
function getBullet(list: List, index: number): Paragraph['bullet'] {
  if (!list.ordered) {
    return true;
  }
  const number = (list.start ?? 1) + index;
  return number === 1 ? { type: 'number' } : { type: 'number', numberStartAt: number };
}

// Flattens one list item with its nested lists into paragraphs; only the first text of an item carries the bullet.
function createListItemParagraphs(
  item: ListItem,
  bullet: Paragraph['bullet'],
  level: number,
  style: RunStyle,
  context: BuildContext,
  images: string[],
): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  let isFirstText = true;
  for (const child of item.children) {
    if (child.type === 'list') {
      child.children.forEach((nested, index) => {
        paragraphs.push(
          ...createListItemParagraphs(
            nested,
            getBullet(child, index),
            level + 1,
            style,
            context,
            images,
          ),
        );
      });
      continue;
    }
    const inline: InlineResult = { runs: [], images };
    if (child.type === 'paragraph') {
      collectInline(child.children, style, context, inline);
    } else {
      inline.runs.push(createRun(toPlainText(child), style));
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
export function createListUnits(list: List, context: BuildContext, style: RunStyle): Unit[] {
  const units: Unit[] = [];
  list.children.forEach((item, index) => {
    const images: string[] = [];
    const paragraphs = createListItemParagraphs(
      item,
      getBullet(list, index),
      0,
      style,
      context,
      images,
    );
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
