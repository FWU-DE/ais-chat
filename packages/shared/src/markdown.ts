import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math-extended';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

export const markdownPlugins = [remarkMath, remarkGfm];

export function createMarkdownProcessor() {
  return unified().use(remarkParse).use(markdownPlugins);
}
