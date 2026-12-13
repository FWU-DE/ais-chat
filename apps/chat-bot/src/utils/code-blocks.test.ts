import { PLOT_LANGUAGE } from '@shared/plot/code-block-meta';
import { describe, expect, it, vi } from 'vitest';

import { getCodeFileName, replacePlotBlocks } from './code-blocks';

describe('replacePlotBlocks', () => {
  const describePlot = (title?: string) => (title ? `Grafik: ${title}` : 'Grafik');
  const plot = (info = '') => `\`\`\`${PLOT_LANGUAGE}${info}\n{"elements":[]}\n\`\`\``;

  it('replaces a plot block with its title', () => {
    const markdown = `Vorher\n\n${plot(' title="Sinus"')}\n\nNachher`;
    expect(replacePlotBlocks(markdown, describePlot)).toBe('Vorher\n\nGrafik: Sinus\n\nNachher');
  });

  it('describes a plot block without a title', () => {
    expect(replacePlotBlocks(plot(), describePlot)).toBe('Grafik');
  });

  it('replaces every plot block', () => {
    const markdown = `${plot(' title="A"')}\n\nText\n\n${plot(' title="B"')}`;
    expect(replacePlotBlocks(markdown, describePlot)).toBe('Grafik: A\n\nText\n\nGrafik: B');
  });

  it('keeps other code blocks and text unchanged', () => {
    const markdown = '```js title="demo.js"\nconst a = 1;\n```\n\n- Punkt\n- Ende';
    expect(replacePlotBlocks(markdown, describePlot)).toBe(markdown);
  });

  it('only replaces the plot block between other code blocks', () => {
    const code = '```py\nx = 1\n```';
    expect(replacePlotBlocks(`${code}\n\n${plot(' title="A"')}\n\n${code}`, describePlot)).toBe(
      `${code}\n\nGrafik: A\n\n${code}`,
    );
  });

  it('does not recognize the former language name', () => {
    const markdown = '```plot title="Alt"\n{}\n```';
    expect(replacePlotBlocks(markdown, describePlot)).toBe(markdown);
  });

  it('replaces a block that is not closed yet', () => {
    expect(replacePlotBlocks('Text\n\n```jsxgraph-json title="A"\n{"elem', describePlot)).toBe(
      'Text\n\nGrafik: A',
    );
  });

  it('replaces a plot block inside a list item, preserving its indentation', () => {
    const markdown = `- Punkt\n\n  ${plot(' title="A"').replaceAll('\n', '\n  ')}\n\n- Ende`;
    const result = replacePlotBlocks(markdown, describePlot);
    expect(result).toContain('\n  Grafik: A');
    expect(result).not.toContain(PLOT_LANGUAGE);
    expect(result).toContain('- Ende');
  });

  it('replaces a plot block inside a blockquote, preserving its prefix', () => {
    const markdown = `> ${plot(' title="A"').replaceAll('\n', '\n> ')}`;
    expect(replacePlotBlocks(markdown, describePlot)).toBe('> Grafik: A');
  });

  it('takes the title from the info string, not from the JSON', () => {
    const markdown = `\`\`\`${PLOT_LANGUAGE}\n{"title":"Aus JSON"}\n\`\`\``;
    expect(replacePlotBlocks(markdown, describePlot)).toBe('Grafik');
  });
});

describe('getCodeFileName', () => {
  it('uses a title that is a file name', async () => {
    expect(await getCodeFileName({ language: 'python', title: 'hello.py' })).toBe('hello.py');
    expect(await getCodeFileName({ language: 'text', title: 'Dockerfile' })).toBe('Dockerfile');
  });

  it('appends the language extension to a descriptive title', async () => {
    expect(await getCodeFileName({ language: 'python', title: 'Sortierfunktion' })).toBe(
      'Sortierfunktion.py',
    );
  });

  it.each([
    ['js', '.js'],
    ['yml', '.yml'],
    ['c++', '.cpp'],
    ['c#', '.cs'],
  ])('resolves the language %s to %s', async (language, extension) => {
    expect(await getCodeFileName({ language })).toBe(`code${extension}`);
  });

  it('falls back to txt for a missing or unknown language', async () => {
    expect(await getCodeFileName({})).toBe('code.txt');
    expect(await getCodeFileName({ language: 'nonsense', title: 'Beispiel' })).toBe('Beispiel.txt');
  });

  it('limits the length in bytes and keeps the extension', async () => {
    const fileName = await getCodeFileName({ language: 'python', title: `${'ä'.repeat(300)}.py` });
    expect(new TextEncoder().encode(fileName).length).toBeLessThanOrEqual(200);
    expect(fileName.endsWith('.py')).toBe(true);
  });

  it('retries loading the language data after a failure', async () => {
    vi.resetModules();
    let failing = true;
    vi.doMock('linguist-languages', async (importOriginal) => {
      if (failing) throw new Error('chunk load failed');
      return importOriginal();
    });
    const { getCodeFileName: isolated } = await import('./code-blocks');
    await expect(isolated({ language: 'python' })).rejects.toThrow();

    failing = false;
    vi.resetModules();
    vi.doMock('linguist-languages', async (importOriginal) => importOriginal());
    expect(await isolated({ language: 'python' })).toBe('code.py');
    vi.doUnmock('linguist-languages');
  });
});
