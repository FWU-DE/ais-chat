// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';

import { TOOL_NAMES } from '@/types/tool-names';

import { formatConversationExport } from './conversation-export';

const header = {
  createdAt: '2026-11-19T10:00:00.000Z',
  modelName: 'Modell',
  conversationTitle: 'Meine Konversation',
};

describe('formatConversationExport', () => {
  it('preserves the title, message order, text and uploaded images', () => {
    const { markdownBlocks } = formatConversationExport({
      ...header,
      messages: [
        { id: 'q', role: 'user', content: 'Mein Bild ist eine Datei.' },
        { id: 'a', role: 'assistant', content: 'Antwort' },
      ],
      fileMapping: new Map([
        [
          'q',
          [
            { id: 'photo', name: 'Foto (1).PNG' },
            { id: 'notes', name: 'Notizen.pdf' },
          ],
        ],
      ]),
      imageUrl: () => '/preview/Foto (1).PNG',
    });
    const blocks = markdownBlocks.map(({ markdown }) => markdown);
    expect(blocks).toContain('# Konversation: Meine Konversation');
    expect(blocks).toContain('### AIS.chat:');
    expect(
      blocks.slice(blocks.indexOf('### Nutzer/in:'), blocks.indexOf('### Nutzer/in:') + 3),
    ).toEqual([
      '### Nutzer/in:',
      'Mein Bild ist eine Datei.',
      '![Foto (1).PNG](/preview/Foto%20%281%29.PNG)',
    ]);
    expect(blocks.at(-1)).toContain('Modell');
  });

  it('respects each image’s label when a reply compares earlier generated images', () => {
    const content = 'Vorher\n\n![](attachment://original)\n\nNachher\n\n![](attachment://edit)';
    const { markdownBlocks } = formatConversationExport({
      ...header,
      messages: [{ id: 'a', role: 'assistant', content }],
      images: new Map([
        ['attachment://original', { id: 'original', generated: true, localUrl: 'blob:original' }],
        ['attachment://edit', { id: 'edit', generated: true }],
      ]),
      hiddenBadgeFileIds: new Set(['original']),
    });
    const blocks = markdownBlocks.map(({ markdown }) => markdown);
    expect(blocks.filter((block) => block.includes('attachment://'))).toEqual([content]);
    expect(blocks.join('\n')).not.toContain('scaled-image');
    const answer = markdownBlocks.find((block) => block.markdown === content);
    expect(answer?.imageReferences?.get('attachment://original')).toBe('blob:original');
    expect(answer?.imageReferences?.get('attachment://edit')).toBeTypeOf('function');
  });

  it('resolves an image immediately after generation, before file metadata arrives', () => {
    const content = '![](attachment://picture)';
    const options = {
      ...header,
      messages: [
        {
          id: 'a',
          role: 'assistant',
          content,
          activitySteps: [
            {
              kind: 'tool',
              id: 'tool',
              tool: TOOL_NAMES.generateImage,
              generatedImageId: 'picture',
            },
          ],
        },
      ],
    } satisfies Parameters<typeof formatConversationExport>[0];
    const { markdownBlocks } = formatConversationExport(options);
    const answer = markdownBlocks.find((block) => block.markdown === content);
    expect(answer?.imageReferences?.get('attachment://picture')).toBeTypeOf('function');

    const shared = formatConversationExport({
      ...options,
      imageUrl: (id) => `/shared/${id}?sharedSessionId=session&export=true`,
      hiddenBadgeFileIds: new Set(['picture']),
    });
    const sharedAnswer = shared.markdownBlocks.find((block) => block.markdown === content);
    expect(sharedAnswer?.imageReferences?.get('attachment://picture')).toContain(
      '/shared/picture?sharedSessionId=session&export=true',
    );
  });
});
