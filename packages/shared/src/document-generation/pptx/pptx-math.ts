import { escape } from 'he';
import type JSZip from 'jszip';
import katex from 'katex';
import { mml2omml } from 'mathml2omml';

import type { Equation } from './pptx-types';

const MARKER_PATTERN = /<a:t>@@MATH(\d+)@@<\/a:t>/;
const RUN_PATTERN = /<a:r>(?:(?!<\/a:r>)[\s\S])*<\/a:r>/g;
const SLIDE_PARTS = /^ppt\/slides\/slide\d+\.xml$/;
const MATH_FONT = 'Cambria Math';
const MC_NAMESPACE = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const A14_NAMESPACE = 'http://schemas.microsoft.com/office/drawing/2010/main';
const OMML_NAMESPACE = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

// PptxGenJS can only write text, so each equation is a marker run that insertEquations swaps for a real one.
export function registerEquation(equations: Equation[], latex: string, display: boolean) {
  equations.push({ latex, display });
  return `@@MATH${equations.length - 1}@@`;
}

// KaTeX only parses the LaTeX; mathml2omml (already used by the DOCX export) turns its MathML into PowerPoint's format.
function latexToOmml(latex: string, display: boolean) {
  const html = katex.renderToString(latex, {
    output: 'mathml',
    displayMode: display,
    throwOnError: false,
  });
  const mathMl = /<math[\s\S]*<\/math>/.exec(html)?.[0];
  if (mathMl === undefined) {
    throw new Error('KaTeX returned no MathML');
  }

  return (
    mml2omml(
      mathMl
        .replace(/<annotation[\s\S]*?<\/annotation>/g, '')
        // `^{\circ}` has an empty base, which PowerPoint shows as a gap before the degree sign.
        .replace(/<msup><mrow><\/mrow><mo[^>]*>∘<\/mo><\/msup>/g, '<mo>°</mo>'),
      // Without this, `&lt;` and `&amp;` come out as raw `<` and `&`, which makes the slide XML invalid.
      { disableDecode: true },
    )
      // mathml2omml sometimes writes the style value "undefined", which the OMML schema does not allow.
      .replace(/<m:sty m:val="undefined"\/>/g, '')
      // mathml2omml drops the whitespace of `\,` and leaves an empty text.
      .replace(/<m:t xml:space="preserve"><\/m:t>/g, '<m:t xml:space="preserve">\u2009</m:t>')
  );
}

// Equation runs keep the size and color of the text run they replace, but use the math font and no link.
function createMathRunProperties(textRunProperties: string) {
  const size = /\ssz="\d+"/.exec(textRunProperties)?.[0] ?? '';
  const fill = /<a:solidFill>[\s\S]*?<\/a:solidFill>/.exec(textRunProperties)?.[0] ?? '';
  return `<a:rPr lang="en-US"${size}>${fill}<a:latin typeface="${MATH_FONT}"/></a:rPr>`;
}

// An unconvertible formula keeps its LaTeX as plain text instead of failing the whole download.
function createEquationRun(run: string, { latex, display }: Equation) {
  const plainRun = run.replace(MARKER_PATTERN, `<a:t>${escape(latex)}</a:t>`);
  try {
    const textRunProperties = /<a:rPr(?:[^>]*\/>|[\s\S]*?<\/a:rPr>)/.exec(run)?.[0] ?? '<a:rPr/>';
    const mathRunProperties = createMathRunProperties(textRunProperties);
    // mathml2omml writes a Word-only <w:rPr/> there; PowerPoint expects <a:rPr> after <m:rPr>.
    const withRunProperties = latexToOmml(latex, display).replace(
      /<m:r>(?:<w:rPr\/>)?(<m:rPr>[\s\S]*?<\/m:rPr>)?/g,
      (_match: string, properties: string | undefined) =>
        `<m:r>${properties ?? ''}${mathRunProperties}`,
    );
    const math = display
      ? `<m:oMathPara xmlns:m="${OMML_NAMESPACE}">${withRunProperties}</m:oMathPara>`
      : withRunProperties;

    // The fallback is for readers without a14 support; PowerPoint uses the equation.
    return `<mc:AlternateContent xmlns:mc="${MC_NAMESPACE}"><mc:Choice xmlns:a14="${A14_NAMESPACE}" Requires="a14"><a14:m>${math}</a14:m></mc:Choice><mc:Fallback>${plainRun}</mc:Fallback></mc:AlternateContent>`;
  } catch {
    return plainRun;
  }
}

export async function insertEquations(zip: JSZip, equations: readonly Equation[]) {
  if (equations.length === 0) {
    return;
  }

  for (const slide of zip.file(SLIDE_PARTS)) {
    const xml = await slide.async('string');
    const updated = xml.replace(RUN_PATTERN, (run) => {
      const index = MARKER_PATTERN.exec(run)?.[1];
      const equation = index === undefined ? undefined : equations[Number(index)];
      return equation === undefined ? run : createEquationRun(run, equation);
    });
    if (updated !== xml) {
      zip.file(slide.name, updated);
    }
  }
}
