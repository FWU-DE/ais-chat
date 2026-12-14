import type { PhrasingContent } from 'mdast';
import type PptxGenJS from 'pptxgenjs';

import { getMarkdownImageUrl } from '../document-images';
import { CODE_FONT } from './pptx-layout';
import { registerEquation } from './pptx-math';
import type { BuildContext, Paragraph, RunStyle, TextRun } from './pptx-types';

export function toPlainText(node: object): string {
  const { value, children } = node as { value?: string; children?: object[] };
  if (typeof value === 'string') {
    return value;
  }
  return (children ?? []).map(toPlainText).join('');
}

// We do not want potentially harmful schemas (like javascript) to become active links in PowerPoint.
function isWebUrl(url: string) {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

// Maps Markdown inline styles to PptxGenJS text run options.
export function createRun(text: string, style: RunStyle): TextRun {
  const options: PptxGenJS.TextPropsOptions = {};
  if (style.bold) options.bold = true;
  if (style.italic) options.italic = true;
  if (style.strike) options.strike = 'sngStrike';
  if (style.color !== undefined) options.color = style.color;
  if (style.code) options.fontFace = CODE_FONT;
  if (style.link !== undefined && isWebUrl(style.link)) {
    options.hyperlink = { url: style.link };
    options.underline = { style: 'sng' };
  }
  return { text, options };
}

export type InlineResult = { runs: TextRun[]; images: string[] };

// PptxGenJS takes text runs, not Markdown: walks inline nodes into runs and collects images found in the text.
export function collectInline(
  nodes: PhrasingContent[],
  style: RunStyle,
  context: BuildContext,
  result: InlineResult,
) {
  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        result.runs.push(createRun(node.value, style));
        break;
      case 'strong':
        collectInline(node.children, { ...style, bold: true }, context, result);
        break;
      case 'emphasis':
        collectInline(node.children, { ...style, italic: true }, context, result);
        break;
      case 'delete':
        collectInline(node.children, { ...style, strike: true }, context, result);
        break;
      case 'link':
        collectInline(
          node.children,
          { ...style, link: node.url, color: context.theme.link },
          context,
          result,
        );
        break;
      case 'inlineCode':
        result.runs.push(createRun(node.value, { ...style, code: true }));
        break;
      case 'break':
        result.runs.push(createRun('\n', style));
        break;
      case 'image':
      case 'imageReference': {
        const url = getMarkdownImageUrl(node, context.definitions);
        if (url !== undefined) result.images.push(url);
        break;
      }
      case 'footnoteReference':
        result.runs.push(createRun(`[${node.identifier}]`, style));
        break;
      case 'html':
        break;
      default:
        if ((node as { type: string }).type === 'inlineMath') {
          const { value } = node as unknown as { value: string };
          result.runs.push(createRun(registerEquation(context.equations, value, false), style));
        } else if ('children' in node) {
          collectInline(node.children as PhrasingContent[], style, context, result);
        }
    }
  }
}

// Keeps the plain text next to the runs because the height estimate needs it.
export function createParagraph(
  inline: InlineResult,
  fontSize: number,
  level = 0,
  bullet?: Paragraph['bullet'],
): Paragraph {
  return {
    runs: inline.runs,
    text: inline.runs.map(({ text }) => String(text)).join(''),
    level,
    fontSize,
    bullet,
  };
}
