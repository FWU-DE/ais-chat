// Language of fenced code blocks that are rendered as JSXGraph plots.
export const PLOT_LANGUAGE = 'jsxgraph-json';

const TITLE_PATTERN = /(?:^|\s)title=(?:"([^"]*)"|'([^']*)')/;

// The fence info string (`js title="Titel"`) is split by the markdown libraries,
// only the `title="…"` attribute (the common docs convention) is read from it.
export function getCodeTitle(meta: string | null | undefined) {
  const match = meta ? TITLE_PATTERN.exec(meta) : null;
  const title = (match?.[1] ?? match?.[2])?.trim();
  return title || undefined;
}
