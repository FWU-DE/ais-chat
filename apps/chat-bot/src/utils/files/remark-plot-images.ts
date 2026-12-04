import type { Paragraph, Root } from 'mdast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';

import { getCodeTitle, PLOT_LANGUAGE } from '@/utils/code-blocks';

import { renderDocumentPlots } from './document-markdown';
import type { PlotImage } from './plot-image';

type RemarkPlotImagesOptions = {
  // Receives the rendered image of every replaced plot, keyed by the url of its image node.
  images: Map<string, PlotImage>;
  // Language for plot blocks that could not be rendered, e.g. one a syntax highlighter knows.
  fallbackLang?: string;
};

// Replaces each plot block that can be rendered by an image node; other plot blocks stay code.
export const remarkPlotImages: Plugin<[RemarkPlotImagesOptions], Root> = ({
  images,
  fallbackLang,
}) => {
  const urlsByCode = new Map<string, string>();

  return async (root) => {
    const plotImages = await renderDocumentPlots(root);

    visit(root, 'code', (node, index, parent) => {
      if (node.lang !== PLOT_LANGUAGE) {
        return;
      }

      const image = plotImages.get(node.value);
      if (image === undefined || parent === undefined || index === undefined) {
        if (fallbackLang !== undefined) {
          node.lang = fallbackLang;
        }
        return;
      }

      let url = urlsByCode.get(node.value);
      if (url === undefined) {
        url = `plot:${urlsByCode.size}`;
        urlsByCode.set(node.value, url);
      }
      images.set(url, image);

      const paragraph: Paragraph = {
        type: 'paragraph',
        children: [{ type: 'image', url, alt: getCodeTitle(node.meta) ?? '' }],
      };
      parent.children[index] = paragraph;
    });
  };
};
