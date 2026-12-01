import type { Definition, Heading, Root } from 'mdast';
import PptxGenJS from 'pptxgenjs';
import remarkGfm from 'remark-gfm';
import RemarkMathPlugin from 'remark-math-extended';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';

import {
  arrayBufferToBase64,
  type DocumentImageReferences,
  loadDocumentImage,
} from '../document-images';
import { getReferencedImageSources, renderDocumentPlots } from '../document-markdown';
import { createBlockUnits } from './pptx-blocks';
import { collectInline, type InlineResult, toPlainText } from './pptx-inline';
import { BODY_HEIGHT } from './pptx-layout';
import { applyThemeToPackage } from './pptx-theme-package';
import {
  BODY_FONT,
  BODY_WIDTH,
  CONTENT_MASTER,
  defineMasters,
  MARGIN_X,
  PPTX_THEME,
  type PptxTheme,
  TITLE_MASTER,
} from './pptx-themes';
import type { BuildContext, ImageSource, SlideDraft, Unit } from './pptx-types';

const PPTX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const MAX_IMAGE_PIXELS = 1000;

// `#` and `##` headings and `---` start a new slide; everything else belongs to the current slide.
function splitIntoSlides(root: Root): SlideDraft[] {
  const slides: SlideDraft[] = [];
  let current: SlideDraft = { blocks: [] };
  const flush = () => {
    if (current.title !== undefined || current.blocks.length > 0) {
      slides.push(current);
    }
  };
  for (const block of root.children) {
    if (block.type === 'heading' && (block as Heading).depth <= 2) {
      flush();
      current = { title: toPlainText(block), depth: (block as Heading).depth, blocks: [] };
    } else if (block.type === 'thematicBreak') {
      flush();
      current = { blocks: [] };
    } else {
      current.blocks.push(block);
    }
  }
  flush();
  return slides;
}

// Font, color and position come from the title placeholder of the slide master.
function addTitle(slide: PptxGenJS.Slide, title: string, isTitleSlide: boolean) {
  slide.addText(title, {
    placeholder: 'title',
    ...(!isTitleSlide && title.length > 60 ? { fontSize: 24 } : {}),
    fit: 'shrink',
  });
}

function addSubtitle(slide: PptxGenJS.Slide, subtitle: string, theme: PptxTheme) {
  slide.addText(subtitle, {
    x: MARGIN_X,
    y: 4.9,
    w: BODY_WIDTH,
    h: 1.2,
    fontSize: 24,
    fontFace: BODY_FONT,
    color: theme.titleSlide.subtitle,
    align: 'center',
    valign: 'top',
    fit: 'shrink',
  });
}

type Cover = { subtitle: string };

// The opening `#` heading with at most one text paragraph becomes the title slide; a heading alone is a section slide.
// A paragraph with an image stays normal content, otherwise the image would be dropped.
function getCover(
  draft: SlideDraft,
  isFirst: boolean,
  hasUnits: boolean,
  context: BuildContext,
): Cover | undefined {
  if (draft.title === undefined) {
    return undefined;
  }
  if (!hasUnits) {
    return { subtitle: '' };
  }
  if (!isFirst || draft.depth !== 1) {
    return undefined;
  }

  const texts: string[] = [];
  for (const block of draft.blocks) {
    if (block.type !== 'paragraph') {
      return undefined;
    }
    const inline: InlineResult = { runs: [], images: [] };
    collectInline(block.children, {}, context, inline);
    if (inline.images.length > 0) {
      return undefined;
    }
    const text = inline.runs
      .map((run) => String(run.text))
      .join('')
      .trim();
    if (text !== '') {
      texts.push(text);
    }
  }
  return texts.length <= 1 ? { subtitle: texts[0] ?? '' } : undefined;
}

function addSlides(pptx: PptxGenJS, drafts: SlideDraft[], context: BuildContext) {
  for (const [draftIndex, draft] of drafts.entries()) {
    const units = draft.blocks.flatMap((block) => createBlockUnits(block, context));
    if (units.length === 0 && draft.title === undefined) {
      continue;
    }
    const cover = getCover(draft, draftIndex === 0, units.length > 0, context);
    if (draft.title !== undefined && cover !== undefined) {
      const slide = pptx.addSlide({ masterName: TITLE_MASTER });
      addTitle(slide, draft.title, true);
      if (cover.subtitle !== '') addSubtitle(slide, cover.subtitle, context.theme);
      continue;
    }

    // Content that does not fit moves to a continuation slide with the same title.
    const pages: { unit: Unit; y: number }[][] = [[]];
    let y = 0;
    for (const unit of units) {
      const page = pages[pages.length - 1] as { unit: Unit; y: number }[];
      if (page.length > 0 && y + unit.height > BODY_HEIGHT) {
        pages.push([{ unit, y: 0 }]);
        y = unit.height + unit.gapAfter;
      } else {
        page.push({ unit, y });
        y += unit.height + unit.gapAfter;
      }
    }

    for (const page of pages) {
      const slide = pptx.addSlide({ masterName: CONTENT_MASTER });
      if (draft.title !== undefined) {
        addTitle(slide, draft.title, false);
      }
      page.forEach(({ unit, y: unitY }) => unit.render(slide, unitY));
    }
  }
}

async function loadImages(
  root: Root,
  imageReferences: DocumentImageReferences,
): Promise<Map<string, ImageSource>> {
  const referencedSources = getReferencedImageSources(root);
  const entries = await Promise.all(
    [...imageReferences.entries()]
      .filter(([source]) => referencedSources.has(source))
      .map(async ([source, url]) => {
        const image = await loadDocumentImage(url, MAX_IMAGE_PIXELS);
        return [
          source,
          {
            data: `${image.mimeType};base64,${arrayBufferToBase64(image.data)}`,
            width: image.width,
            height: image.height,
          },
        ] as const;
      }),
  );
  return new Map(entries);
}

// Builds an editable presentation: one slide per `#`/`##` heading or `---`, with content laid out top to bottom.
export async function markdownToPptxBlob(
  markdown: string,
  imageReferences: DocumentImageReferences = new Map(),
  title = 'Dokument',
): Promise<Blob> {
  const root = unified()
    .use(remarkParse)
    .use(RemarkMathPlugin)
    .use(remarkGfm)
    .parse(markdown) as Root;
  const [images, plotImages] = await Promise.all([
    loadImages(root, imageReferences),
    renderDocumentPlots(root),
  ]);
  const plots = new Map(
    [...plotImages].map(([code, image]) => [
      code,
      {
        data: `image/png;base64,${arrayBufferToBase64(image.data)}`,
        width: image.width,
        height: image.height,
      },
    ]),
  );
  const definitions = new Map<string, string>();
  visit(root, 'definition', (node: Definition) => {
    definitions.set(node.identifier, node.url);
  });

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = title;
  defineMasters(pptx);
  addSlides(pptx, splitIntoSlides(root), { theme: PPTX_THEME, images, plots, definitions });

  const data = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  return new Blob([await applyThemeToPackage(data, PPTX_THEME)], { type: PPTX_MIME_TYPE });
}
