import { TOOL_NAMES } from '@/types/tool-names';

const OVERVIEW = `- Creates documents as Word file (DOCX), PDF, HTML file or PowerPoint presentation (PPTX), for example worksheets, summaries or teaching material. Call \`${TOOL_NAMES.generateDocument}\` with the format, a meaningful title and the complete content.`;

const PLOT_HINT =
  ' You can embed drawings: first call `' +
  TOOL_NAMES.createPlot +
  '`, then insert its result unchanged as a code block ```jsxgraph-json title="Short title" ... ``` into the content instead of describing values only as a table.';

const docxAndPdf = (includePlots: boolean) =>
  `- For **DOCX and PDF**: Use full Markdown as content. Use LaTeX for mathematical formulas in Markdown: inline formulas between \`$...$\` and display formulas between \`$$...$$\`.${includePlots ? PLOT_HINT : ''}`;

const PPTX_PLOTS = `
  - Charts and graphs: As for DOCX and PDF, call \`${TOOL_NAMES.createPlot}\` and insert the \`\`\`jsxgraph-json\`\`\` code block unchanged on the slide (ideally a slide with only a heading and the drawing).`;

const pptx = (
  includePlots: boolean,
) => `- For **PPTX**: Use Markdown. Each \` # \` heading starts a new slide and becomes its title; \` --- \` starts a slide without a title. Use \` ## \` and \` ### \` for subheadings within a slide. Keep every slide short: at most 10 lines with at most 60 characters each (few bullet points, a table or an image) instead of long paragraphs.
  - Title slide: The first \`#\` heading followed by at most one paragraph of text becomes the title slide, and the paragraph is its subtitle.${includePlots ? PPTX_PLOTS : ''}
  - Formulas: Use LaTeX as for DOCX and PDF (inline between \`$...$\`, display between \`$$...$$\`). They appear in PowerPoint as editable equations.`;

const CONFIRMATION_AND_DESIGN = `- For **DOCX, PDF and PPTX**: Before calling the tool, briefly list in bullet points which content you will add to the file and let the user confirm it. Only create the file after the user agrees. If the user asks for specific designs, colors, fonts or layouts, tell them that the design cannot be customized, but that they can adjust the file afterwards in a software of their choice. For PPTX, also mention that PowerPoint offers standard design templates and color palettes that can be applied to the presentation.`;

const HTML = `- For **HTML**: Use a complete HTML document that starts with \`<!doctype html>\` and contains an \`<html>\` element. Use inline JavaScript if interactivity is needed.`;

const IMAGES = `- For uploaded images, use exactly the reference from the respective \`<attachment ref="...">\` attribute: for DOCX, PDF and PPTX as Markdown image target, e.g. \`![Description](attachment://...)\`, and for HTML as \`src\` of an \`<img>\` element, e.g. \`<img src="attachment://..." alt="Description">\`; do not use the file name as image target. Generated images can be referenced the same way, by \`attachment://<fileId>\` with the fileId from the image result, only when the user asks for them in the document. Other file formats (Excel, images etc.) cannot be created.`;

export function buildGenerateDocumentGuidelines({ includePlots }: { includePlots: boolean }) {
  return [
    OVERVIEW,
    CONFIRMATION_AND_DESIGN,
    docxAndPdf(includePlots),
    pptx(includePlots),
    HTML,
    IMAGES,
  ].join('\n');
}
