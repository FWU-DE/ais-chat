import JSZip from 'jszip';
import type { Definition, PhrasingContent, Root } from 'mdast';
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
  type LoadedDocumentImage,
} from '../document-images';
import { getReferencedImageSources, renderDocumentPlots } from '../document-markdown';
import { PPTX_IMAGE_SIZE } from '../generated-document-format';
import { createBlockUnits } from './pptx-blocks';
import { collectInline, type InlineResult } from './pptx-inline';
import { BODY_HEIGHT, paginate } from './pptx-layout';
import { insertEquations } from './pptx-math';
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

function toImageSource({ data, mimeType, width, height }: LoadedDocumentImage): ImageSource {
  return { data: `${mimeType};base64,${arrayBufferToBase64(data)}`, width, height };
}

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
    if (block.type === 'heading' && block.depth <= 2) {
      flush();
      current = { title: block.children, depth: block.depth, blocks: [] };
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

// Runs keep inline formatting and formulas; font, color and position come from the master's title placeholder.
function addTitle(
  slide: PptxGenJS.Slide,
  title: PhrasingContent[],
  isTitleSlide: boolean,
  context: BuildContext,
) {
  const inline: InlineResult = { runs: [], images: [] };
  collectInline(title, {}, context, inline);
  const length = inline.runs.reduce((sum, run) => sum + String(run.text).length, 0);
  slide.addText(inline.runs, {
    placeholder: 'title',
    ...(!isTitleSlide && length > 60 ? { fontSize: 24 } : {}),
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
  // Formulas would leak their marker text into the subtitle, so they keep the slide as normal content.
  const probe: BuildContext = { ...context, equations: [] };
  for (const block of draft.blocks) {
    if (block.type !== 'paragraph') {
      return undefined;
    }
    const inline: InlineResult = { runs: [], images: [] };
    collectInline(block.children, {}, probe, inline);
    if (inline.images.length > 0 || probe.equations.length > 0) {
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
      addTitle(slide, draft.title, true, context);
      if (cover.subtitle !== '') addSubtitle(slide, cover.subtitle, context.theme);
      continue;
    }

    // Content that does not fit moves to a continuation slide with the same title.
    const pages = paginate(
      units,
      BODY_HEIGHT,
      (unit: Unit) => unit.height,
      (unit) => unit.gapAfter,
    );
    for (const page of pages) {
      const slide = pptx.addSlide({ masterName: CONTENT_MASTER });
      if (draft.title !== undefined) {
        addTitle(slide, draft.title, false, context);
      }
      page.forEach(({ item, y }) => item.render(slide, y));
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
        const image = await loadDocumentImage(url, PPTX_IMAGE_SIZE);
        return [source, toImageSource(image)] as const;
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
      toImageSource({ ...image, mimeType: 'image/png' }),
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
  const context: BuildContext = { theme: PPTX_THEME, images, plots, definitions, equations: [] };
  addSlides(pptx, splitIntoSlides(root), context);

  const written = (await pptx.write({
    outputType: 'arraybuffer',
    compression: true,
  })) as ArrayBuffer;
  if (context.equations.length === 0) {
    return new Blob([written], { type: PPTX_MIME_TYPE });
  }
  const zip = await JSZip.loadAsync(written);
  await insertEquations(zip, context.equations);
  const data = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  return new Blob([data], { type: PPTX_MIME_TYPE });
}
