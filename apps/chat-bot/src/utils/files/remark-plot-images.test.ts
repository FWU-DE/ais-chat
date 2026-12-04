import type { Root } from 'mdast';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ renderPlotImage: vi.fn() }));

vi.mock('@/components/chat/plot/live-plots', () => ({ activateLivePlots: () => () => {} }));
vi.mock('@/components/chat/plot/rendered-plots', () => ({ getPlotKey: () => 'plot-key' }));
vi.mock('./plot-image', () => ({
  renderPlotImage: mocks.renderPlotImage,
  waitForPlotActivation: vi.fn().mockResolvedValue(undefined),
}));

import type { PlotImage } from './plot-image';
import { remarkPlotImages } from './remark-plot-images';

const PLOT = '{"elements":[["point",[0,0]]]}';
const image = { data: new ArrayBuffer(1), width: 10, height: 20 };

async function run(markdown: string, fallbackLang?: string) {
  const images = new Map<string, PlotImage>();
  const processor = unified().use(remarkParse).use(remarkPlotImages, { images, fallbackLang });
  const root = (await processor.run(processor.parse(markdown))) as Root;
  return { root, images };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.renderPlotImage.mockResolvedValue(image);
});

describe('remarkPlotImages', () => {
  it('replaces a rendered plot by a paragraph with an image node and registers the image', async () => {
    const { root, images } = await run(`\`\`\`jsxgraph-json title="Sinus"\n${PLOT}\n\`\`\``);

    expect(root.children).toEqual([
      expect.objectContaining({
        type: 'paragraph',
        children: [expect.objectContaining({ type: 'image', alt: 'Sinus', url: 'plot:0' })],
      }),
    ]);
    expect(images.get('plot:0')).toBe(image);
  });

  it('shares one image between identical plots', async () => {
    const { root, images } = await run(
      `\`\`\`jsxgraph-json\n${PLOT}\n\`\`\`\n\n\`\`\`jsxgraph-json\n${PLOT}\n\`\`\``,
    );

    expect(images.size).toBe(1);
    expect(mocks.renderPlotImage).toHaveBeenCalledOnce();
    expect(root.children).toHaveLength(2);
  });

  it('keeps plots that cannot be rendered as code, optionally with a fallback language', async () => {
    mocks.renderPlotImage.mockResolvedValue(undefined);

    const { root, images } = await run(`\`\`\`jsxgraph-json\n${PLOT}\n\`\`\``, 'json');

    expect(images.size).toBe(0);
    expect(root.children).toEqual([expect.objectContaining({ type: 'code', lang: 'json' })]);
  });

  it('leaves other code blocks untouched', async () => {
    const { root } = await run('```ts\nconst x = 1;\n```', 'json');

    expect(root.children).toEqual([expect.objectContaining({ type: 'code', lang: 'ts' })]);
  });
});
