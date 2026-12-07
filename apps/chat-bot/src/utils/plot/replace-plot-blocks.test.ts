import type { Root } from 'mdast';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';

import { replacePlotBlocksWithImages } from './replace-plot-blocks';

const parse = (markdown: string) => unified().use(remarkParse).parse(markdown) as Root;

describe('replacePlotBlocksWithImages', () => {
  it('replaces resolved plot blocks by an image paragraph with the block title as alt text', () => {
    const root = parse('```jsxgraph-json title="Sinus"\nA\n```');

    replacePlotBlocksWithImages(root, () => 'plot:0', 'Plot');

    expect(root.children).toEqual([
      expect.objectContaining({
        type: 'paragraph',
        children: [expect.objectContaining({ type: 'image', url: 'plot:0', alt: 'Sinus' })],
      }),
    ]);
  });

  it('uses the fallback alt text without a title', () => {
    const root = parse('```jsxgraph-json\nA\n```');

    replacePlotBlocksWithImages(root, () => 'plot:0', 'Plot');

    expect(root.children[0]).toMatchObject({ children: [{ type: 'image', alt: 'Plot' }] });
  });

  it('keeps unresolved plot blocks and other code blocks', () => {
    const root = parse('```jsxgraph-json\nA\n```\n\n```ts\nB\n```');

    replacePlotBlocksWithImages(root, (code) => (code === 'B' ? 'plot:0' : undefined));

    expect(root.children.map((child) => child.type)).toEqual(['code', 'code']);
  });
});
