import { PLOT_LANGUAGE } from '@shared/plot/code-block-meta';
import { getValidPlotSpec, type PlotSpec } from '@shared/plot/plot-spec';
import type { Root } from 'mdast';
import { visit } from 'unist-util-visit';

import { activateLivePlots } from '@/components/chat/plot/live-plots';
import { getPlotKey } from '@/components/chat/plot/rendered-plots';

import { type PlotImage, renderPlotImage, waitForPlotActivation } from './plot-image';

// Mirrors the plot limit of the PDF request schema; the other formats have no limit.
export const MAX_PLOTS = 10;

// Renders each distinct, valid jsxgraph-json block to a PNG keyed by its code;
// plots can only be drawn in the browser, so they are embedded as images.
export async function renderDocumentPlots(
  root: Root,
  { maxPlots = Number.POSITIVE_INFINITY }: { maxPlots?: number } = {},
): Promise<Map<string, PlotImage>> {
  const specs = new Map<string, PlotSpec>();
  visit(root, 'code', (node) => {
    const spec = node.lang === PLOT_LANGUAGE ? getValidPlotSpec(node.value) : undefined;
    if (spec !== undefined && specs.size < maxPlots) {
      specs.set(node.value, spec);
    }
  });
  const images = new Map<string, PlotImage>();
  if (specs.size === 0) {
    return images;
  }

  const restoreLivePlots = activateLivePlots(new Set([...specs.values()].map(getPlotKey)));
  try {
    await waitForPlotActivation();
    await Promise.all(
      [...specs].map(async ([code, spec]) => {
        const image = await renderPlotImage(spec);
        if (image !== undefined) {
          images.set(code, image);
        }
      }),
    );
  } finally {
    restoreLivePlots();
  }
  return images;
}
