import {
  getMarkdownDefinitions,
  getMarkdownImageUrl,
} from '@shared/document-generation/document-images';
import { createMarkdownProcessor } from '@shared/markdown';
import { getCodeTitle, PLOT_LANGUAGE } from '@shared/plot/code-block-meta';
import { visit } from 'unist-util-visit';

import { type ConversationImages, getChatImageAlt } from '@/utils/images/conversation-images';

type ActionPart = string | { url: string; alt?: string | null };

const parser = createMarkdownProcessor();

// Preserve the original Markdown around each plot or image, including list and blockquote prefixes.
export function parseMessageActionParts(
  markdown: string,
  includeImages: boolean,
  describePlot: (title?: string) => string,
): ActionPart[] {
  if (!includeImages && !markdown.includes(PLOT_LANGUAGE)) return [markdown];

  const root = parser.parse(markdown);
  const definitions = getMarkdownDefinitions(root);
  const parts: ActionPart[] = [];
  let offset = 0;
  visit(root, (node) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;

    let part: ActionPart;
    if (node.type === 'code' && node.lang === PLOT_LANGUAGE) {
      part = describePlot(getCodeTitle(node.meta));
    } else if (includeImages && (node.type === 'image' || node.type === 'imageReference')) {
      const url = getMarkdownImageUrl(node, definitions);
      if (!url?.startsWith('attachment://')) return;
      part = { url, alt: node.alt };
    } else if (
      includeImages &&
      node.type === 'definition' &&
      node.url.startsWith('attachment://')
    ) {
      part = '';
    } else {
      return;
    }
    parts.push(markdown.slice(offset, start), part);
    offset = end;
  });
  parts.push(markdown.slice(offset));
  return parts;
}

function joinWords(left: string, right: string) {
  const needsSpace = /[\p{L}\p{M}\p{N}]$/u.test(left) && /^[\p{L}\p{N}]/u.test(right);
  return needsSpace ? left + ' ' + right : left + right;
}

export function getMessageActionText(
  parts: readonly ActionPart[],
  reply?: { images: ConversationImages; generatedAlt: string },
) {
  let copy = '';
  let speech = '';
  for (const part of parts) {
    if (typeof part === 'string') {
      copy = joinWords(copy, part);
      speech = joinWords(speech, part);
    } else if (reply) {
      const image = reply.images.get(part.url);
      if (image) speech = joinWords(speech, getChatImageAlt(part.alt, image, reply.generatedAlt));
    }
  }
  return { copy, speech };
}
