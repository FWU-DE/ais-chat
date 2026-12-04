import type PptxGenJS from 'pptxgenjs';

// Slide dimensions and offsets are in inches (PptxGenJS default).
export const SLIDE_WIDTH = 13.33;
export const SLIDE_HEIGHT = 7.5;
export const MARGIN_X = 0.6;
export const BODY_WIDTH = SLIDE_WIDTH - 2 * MARGIN_X;
export const TITLE_Y = 0.35;
export const TITLE_HEIGHT = 0.9;

// Theme font references: PowerPoint resolves them from the theme, so Design > Fonts restyles every slide.
export const HEADING_FONT = '+mj-lt'; // Major/heading Latin font
export const BODY_FONT = '+mn-lt'; // Minor/body Latin font

export const CONTENT_MASTER = 'content';
export const TITLE_MASTER = 'title';

type SchemeColor = PptxGenJS.ThemeColor;

// Colors name scheme slots instead of hex values, so swapping the palette in PowerPoint recolors the deck.
// The design is light (bg1 = lt1), so Design > Variants > Background Styles can switch it to dark.
// Slots resolve via the default Office theme PptxGenJS writes
export type PptxTheme = {
  text: SchemeColor;
  heading: SchemeColor;
  muted: SchemeColor;
  link: SchemeColor;
  codeBackground: SchemeColor;
  tableHeaderFill: SchemeColor;
  tableHeaderText: SchemeColor;
  border: SchemeColor;
  titleSlide: { background: SchemeColor; title: SchemeColor; subtitle: SchemeColor };
};

export const PPTX_THEME: PptxTheme = {
  text: 'tx1',
  heading: 'tx2',
  muted: 'tx2',
  link: 'accent1',
  codeBackground: 'bg2',
  tableHeaderFill: 'tx2',
  tableHeaderText: 'bg1',
  border: 'bg2',
  titleSlide: { background: 'tx2', title: 'bg1', subtitle: 'bg2' },
};

// Titles are placeholders, so PowerPoint's slide master view, outline and screen readers know them.
export function defineMasters(pptx: PptxGenJS) {
  pptx.defineSlideMaster({
    title: CONTENT_MASTER,
    background: { color: 'bg1' },
    objects: [
      {
        placeholder: {
          options: {
            name: 'title',
            type: 'title',
            x: MARGIN_X,
            y: TITLE_Y,
            w: BODY_WIDTH,
            h: TITLE_HEIGHT,
            fontSize: 32,
            bold: true,
            color: PPTX_THEME.heading,
            fontFace: HEADING_FONT,
            align: 'left',
            valign: 'top',
          },
          text: '',
        },
      },
    ],
    slideNumber: {
      x: SLIDE_WIDTH - 1.2,
      y: SLIDE_HEIGHT - 0.55,
      w: 0.7,
      h: 0.3,
      align: 'right',
      fontSize: 12,
      fontFace: BODY_FONT,
      color: PPTX_THEME.muted,
    },
  });
  pptx.defineSlideMaster({
    title: TITLE_MASTER,
    background: { color: PPTX_THEME.titleSlide.background },
    objects: [
      {
        placeholder: {
          options: {
            name: 'title',
            type: 'title',
            x: MARGIN_X,
            y: 1.6,
            w: BODY_WIDTH,
            h: 2.8,
            fontSize: 44,
            bold: true,
            color: PPTX_THEME.titleSlide.title,
            fontFace: HEADING_FONT,
            align: 'center',
            valign: 'bottom',
          },
          text: '',
        },
      },
    ],
  });
}
