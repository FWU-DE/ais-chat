import type { Root } from 'mdast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';

import { PLOT_LANGUAGE } from '@/utils/code-blocks';
import { replacePlotBlocksWithImages } from '@/utils/plot/replace-plot-blocks';

import { renderDocumentPlots } from './document-markdown';
import type { PlotImage } from './plot-image';

type RemarkPlotImagesOptions = {
  // Receives the rendered image of every replaced plot, keyed by the url of its image node.
  images: Map<string, PlotImage>;
  // Language for plot blocks that could not be rendered, e.g. one a syntax highlighter knows.
  fallbackLang?: string;
  // Plots beyond this number stay code blocks; unlimited by default.
  maxPlots?: number;
};

// Replaces each plot block that can be rendered by an image node; other plot blocks stay code.
export const remarkPlotImages: Plugin<[RemarkPlotImagesOptions], Root> = ({
  images,
  fallbackLang,
  maxPlots,
}) => {
  const urlsByCode = new Map<string, string>();

  return async (root) => {
    const plotImages = await renderDocumentPlots(root, { maxPlots });

    replacePlotBlocksWithImages(root, (code) => {
      const image = plotImages.get(code);
      if (image === undefined) {
        return undefined;
      }
      let url = urlsByCode.get(code);
      if (url === undefined) {
        url = `plot:${urlsByCode.size}`;
        urlsByCode.set(code, url);
      }
      images.set(url, image);
      return url;
    });

    if (fallbackLang !== undefined) {
      visit(root, 'code', (node) => {
        if (node.lang === PLOT_LANGUAGE) {
          node.lang = fallbackLang;
        }
      });
    }
  };
};
