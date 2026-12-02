import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';

import { insertEquations, registerEquation } from './pptx-math';
import type { Equation } from './pptx-types';

const SLIDE = 'ppt/slides/slide1.xml';

function textRun(text: string) {
  return `<a:r><a:rPr lang="en-US" sz="2000"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:rPr><a:t>${text}</a:t></a:r>`;
}

async function insert(runs: string, equations: Equation[]) {
  const zip = new JSZip();
  zip.file(SLIDE, `<p:sld><a:p>${runs}</a:p></p:sld>`);
  await insertEquations(zip, equations);
  return (await zip.file(SLIDE)?.async('string')) ?? '';
}

describe('registerEquation', () => {
  it('returns numbered markers', () => {
    const equations: Equation[] = [];

    expect(registerEquation(equations, 'a', false)).toBe('@@MATH0@@');
    expect(registerEquation(equations, 'b', true)).toBe('@@MATH1@@');
    expect(equations).toEqual([
      { latex: 'a', display: false },
      { latex: 'b', display: true },
    ]);
  });
});

describe('insertEquations', () => {
  it('replaces an inline marker with an equation that keeps size and color', async () => {
    const xml = await insert(textRun('Text ') + textRun('@@MATH0@@'), [
      { latex: 'x^2', display: false },
    ]);

    expect(xml).toContain(textRun('Text '));
    expect(xml).not.toContain('@@MATH0@@');
    expect(xml).toContain('<a14:m><m:oMath');
    expect(xml).toContain('<m:sSup>');
    expect(xml).toContain('sz="2000"');
    expect(xml).toContain('<a:schemeClr val="tx1"/>');
    expect(xml).toContain('typeface="Cambria Math"');
    expect(xml).not.toContain('<w:rPr');
    expect(xml).toContain('<mc:Fallback>' + textRun('x^2') + '</mc:Fallback>');
  });

  it('wraps display equations in a math paragraph', async () => {
    const xml = await insert(textRun('@@MATH0@@'), [{ latex: 'a+b', display: true }]);

    expect(xml).toContain('<m:oMathPara');
  });

  it('escapes XML characters in the formula', async () => {
    const xml = await insert(textRun('@@MATH0@@'), [{ latex: 'a < b \\& c', display: false }]);

    expect(xml).toContain('&lt;');
    expect(xml).toContain('&amp;');
    expect(xml).not.toMatch(/<m:t[^>]*>[^<]*&(?!lt;|amp;|gt;|quot;|apos;)/);
  });

  it('leaves slides without markers untouched', async () => {
    const xml = await insert(textRun('nur Text'), [{ latex: 'x', display: false }]);

    expect(xml).toBe(`<p:sld><a:p>${textRun('nur Text')}</a:p></p:sld>`);
  });
});
