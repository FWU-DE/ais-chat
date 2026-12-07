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

import { PLOT_PLACEHOLDER, remarkPlotImages } from './remark-plot-images';

const PLOT = '{"elements":[["point",[0,0]]]}';
const image = { data: new Uint8Array([4, 5, 6]).buffer, width: 10, height: 20 };
const IMAGE_URL = 'data:image/png;base64,BAUG';

async function run(markdown: string) {
  const processor = unified().use(remarkParse).use(remarkPlotImages);
  return (await processor.run(processor.parse(markdown))) as Root;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.renderPlotImage.mockResolvedValue(image);
});

describe('remarkPlotImages', () => {
  it('replaces a rendered plot by a paragraph with a data url image', async () => {
    const root = await run(`\`\`\`jsxgraph-json title="Sinus"\n${PLOT}\n\`\`\``);

    expect(root.children).toEqual([
      expect.objectContaining({
        type: 'paragraph',
        children: [expect.objectContaining({ type: 'image', alt: 'Sinus', url: IMAGE_URL })],
      }),
    ]);
  });

  it('renders identical plots only once', async () => {
    const root = await run(
      `\`\`\`jsxgraph-json\n${PLOT}\n\`\`\`\n\n\`\`\`jsxgraph-json\n${PLOT}\n\`\`\``,
    );

    expect(mocks.renderPlotImage).toHaveBeenCalledOnce();
    expect(root.children).toHaveLength(2);
  });

  it('replaces plots that cannot be rendered by a placeholder', async () => {
    mocks.renderPlotImage.mockResolvedValue(undefined);

    const root = await run(`\`\`\`jsxgraph-json\n${PLOT}\n\`\`\``);

    expect(root.children).toEqual([
      expect.objectContaining({
        type: 'paragraph',
        children: [{ type: 'text', value: PLOT_PLACEHOLDER }],
      }),
    ]);
  });

  it('replaces invalid plot json by a placeholder', async () => {
    const root = await run('```jsxgraph-json\nnot json\n```');

    expect(mocks.renderPlotImage).not.toHaveBeenCalled();
    expect(root.children).toEqual([
      expect.objectContaining({ children: [{ type: 'text', value: PLOT_PLACEHOLDER }] }),
    ]);
  });

  it('leaves other code blocks untouched', async () => {
    const root = await run('```ts\nconst x = 1;\n```');

    expect(root.children).toEqual([expect.objectContaining({ type: 'code', lang: 'ts' })]);
  });
});
