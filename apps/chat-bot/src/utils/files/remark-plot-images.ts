import type { Root } from 'mdast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';

import { PLOT_LANGUAGE } from '@/utils/code-blocks';
import { replacePlotBlocksWithImages } from '@/utils/plot/replace-plot-blocks';

import { arrayBufferToBase64 } from './document-images';
import { renderDocumentPlots } from './document-markdown';

export const PLOT_PLACEHOLDER = '[Grafik konnte nicht dargestellt werden]';

// Replaces each plot block by an image node with the PNG as data url, or by a placeholder if it can't be rendered.
export const remarkPlotImages: Plugin<[], Root> = () => {
  return async (root) => {
    const plotImages = await renderDocumentPlots(root);

    replacePlotBlocksWithImages(root, (code) => {
      const image = plotImages.get(code);
      return image === undefined
        ? undefined
        : `data:image/png;base64,${arrayBufferToBase64(image.data)}`;
    });

    visit(root, 'code', (node, index, parent) => {
      if (node.lang === PLOT_LANGUAGE && parent !== undefined && index !== undefined) {
        parent.children[index] = {
          type: 'paragraph',
          children: [{ type: 'text', value: PLOT_PLACEHOLDER }],
        };
      }
    });
  };
};
