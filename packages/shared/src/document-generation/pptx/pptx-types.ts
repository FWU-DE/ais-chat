import type { PhrasingContent, RootContent } from 'mdast';
import type PptxGenJS from 'pptxgenjs';
// Adds the `math` and `inlineMath` node types to mdast.
import type {} from 'remark-math-extended';

import type { PptxTheme } from './pptx-themes';

export type TextRun = PptxGenJS.TextProps;

export type RunStyle = {
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  link?: string;
  color?: PptxGenJS.Color;
};

export type Paragraph = {
  runs: TextRun[];
  text: string;
  level: number;
  fontSize: number;
  bullet?: PptxGenJS.TextPropsOptions['bullet'];
};

export type Equation = { latex: string; display: boolean };

export type ImageSource = { data: string; width: number; height: number };

// A block laid out on a slide; `render` places it at the given distance from the slide's body top.
export type Unit = {
  height: number;
  gapAfter: number;
  render: (slide: PptxGenJS.Slide, y: number) => void;
};

export type SlideDraft = { title?: PhrasingContent[]; blocks: RootContent[] };

export type BuildContext = {
  theme: PptxTheme;
  images: ReadonlyMap<string, ImageSource>;
  definitions: ReadonlyMap<string, string>;
  equations: Equation[];
};
