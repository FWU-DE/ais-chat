import JSZip from 'jszip';

import type { PptxPalette, PptxTheme } from './pptx-themes';

const THEME_PART = 'ppt/theme/theme1.xml';
const COLOR_SLOTS = [
  'dk1',
  'lt1',
  'dk2',
  'lt2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
] as const satisfies readonly (keyof PptxPalette)[];

function createColorScheme(name: string, palette: PptxPalette) {
  const slots = COLOR_SLOTS.map(
    (slot) => `<a:${slot}><a:srgbClr val="${palette[slot]}"/></a:${slot}>`,
  ).join('');
  return `<a:clrScheme name="${name}">${slots}</a:clrScheme>`;
}

// PptxGenJS writes a fixed Office color scheme; replace it so scheme colors (accent1, tx2, ...) resolve to our palette.
export async function applyThemeToPackage(
  data: ArrayBuffer,
  theme: PptxTheme,
): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(data);
  const themePart = zip.file(THEME_PART);
  if (themePart === null) {
    throw new Error(`${THEME_PART} is missing in the generated presentation`);
  }

  const xml = await themePart.async('string');
  if (!xml.includes('<a:clrScheme')) {
    throw new Error('Color scheme is missing in the generated presentation theme');
  }
  zip.file(
    THEME_PART,
    xml
      .replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, createColorScheme(theme.name, theme.palette))
      .replace('name="Office Theme"', `name="${theme.name}"`),
  );
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}
