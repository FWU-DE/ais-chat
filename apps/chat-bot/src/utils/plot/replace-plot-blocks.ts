import type { Root } from 'mdast';
import { visit } from 'unist-util-visit';

import { getCodeTitle, PLOT_LANGUAGE } from '@/utils/code-blocks';

// Replaces each plot block with an image paragraph; blocks without a url stay code.
export function replacePlotBlocksWithImages(
  root: Root,
  getUrl: (code: string) => string | undefined,
  fallbackAlt = '',
) {
  visit(root, 'code', (node, index, parent) => {
    const url = node.lang === PLOT_LANGUAGE ? getUrl(node.value) : undefined;
    if (url === undefined || parent === undefined || index === undefined) {
      return;
    }

    parent.children[index] = {
      type: 'paragraph',
      children: [{ type: 'image', url, alt: getCodeTitle(node.meta) ?? fallbackAlt }],
    };
  });
}
