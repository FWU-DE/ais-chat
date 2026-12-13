import type PptxGenJS from 'pptxgenjs';

import {
  BODY_HEIGHT,
  BODY_Y,
  BOX_PADDING,
  estimateTextHeight,
  fitImage,
  PARAGRAPH_GAP,
} from './pptx-layout';
import { BODY_FONT, BODY_WIDTH, MARGIN_X } from './pptx-themes';
import type { BuildContext, ImageSource, Paragraph, TextRun, Unit } from './pptx-types';

// Packs paragraphs into one text box with its estimated height, so addSlides can place and paginate it.
export function createTextUnit(
  paragraphs: Paragraph[],
  { theme }: BuildContext,
  {
    gapAfter = PARAGRAPH_GAP,
    fill,
    fontFace = BODY_FONT,
  }: { gapAfter?: number; fill?: PptxGenJS.ThemeColor; fontFace?: string } = {},
): Unit {
  // Capped so an oversized block stays on the slide; `fit: 'shrink'` then scales its text down.
  const height = Math.min(estimateTextHeight(paragraphs, BODY_WIDTH), BODY_HEIGHT);
  const runs: TextRun[] = paragraphs.flatMap((paragraph, paragraphIndex) =>
    paragraph.runs.map((run, runIndex) => {
      const isFirst = runIndex === 0;
      const isLast = runIndex === paragraph.runs.length - 1;
      return {
        text: run.text,
        options: {
          ...run.options,
          fontSize: paragraph.fontSize,
          ...(isFirst && paragraph.bullet !== undefined
            ? { bullet: paragraph.bullet, indentLevel: paragraph.level }
            : {}),
          ...(isLast && paragraphIndex < paragraphs.length - 1 ? { breakLine: true } : {}),
        },
      };
    }),
  );
  return {
    height,
    gapAfter,
    render: (slide, y) => {
      slide.addText(runs, {
        x: MARGIN_X,
        y: BODY_Y + y,
        w: BODY_WIDTH,
        h: height,
        margin: BOX_PADDING * 72,
        valign: 'top',
        fit: 'shrink',
        color: theme.text,
        fontFace,
        ...(fill === undefined ? {} : { fill: { color: fill } }),
      });
    },
  };
}

// Image counterpart of a text unit: placement and pagination need its height.
export function createImageUnit(image: ImageSource): Unit {
  const { width, height } = fitImage(image);
  return {
    height,
    gapAfter: PARAGRAPH_GAP,
    render: (slide, y) => {
      slide.addImage({
        data: image.data,
        x: MARGIN_X + (BODY_WIDTH - width) / 2,
        y: BODY_Y + y,
        w: width,
        h: height,
      });
    },
  };
}

// Resolves image sources to loaded uploads; sources we did not load (e.g. external URLs) are skipped.
export function createImageUnits(sources: string[], context: BuildContext): Unit[] {
  return sources.flatMap((source) => {
    const image = context.images.get(source);
    return image === undefined ? [] : [createImageUnit(image)];
  });
}
