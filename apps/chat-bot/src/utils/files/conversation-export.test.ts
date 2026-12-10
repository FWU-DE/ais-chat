import { describe, expect, it } from 'vitest';

import { createConversationExportMessages, formatConversationExport } from './conversation-export';

describe('createConversationExportMessages with generated images', () => {
  it('does not append a generated image that is already in the answer content', () => {
    const messages = createConversationExportMessages({
      messages: [
        {
          id: 'message-1',
          role: 'assistant',
          content: 'Hier:\n\n![](attachment://image-1)',
        },
      ],
      fileMapping: new Map([['message-1', [{ id: 'image-1', name: 'generated.png' }]]]),
      imageUrl: (file) => `/preview/${file.id}`,
    });

    expect(messages[0]?.images).toEqual([]);
  });

  it('still appends uploaded images that are not referenced in the content', () => {
    const messages = createConversationExportMessages({
      messages: [{ id: 'message-1', role: 'assistant', content: 'Antwort' }],
      fileMapping: new Map([['message-1', [{ id: 'image-1', name: 'Foto.png' }]]]),
      imageUrl: (file) => `/preview/${file.id}`,
    });

    expect(messages[0]?.images).toEqual([{ alt: 'Foto.png', url: '/preview/image-1' }]);
  });

  it('exports a generated image once, at its position in the answer', () => {
    const messages = createConversationExportMessages({
      messages: [
        {
          id: 'message-1',
          role: 'assistant',
          content: 'Vorher\n\n![](attachment://image-1)\n\nNachher',
        },
      ],
      fileMapping: new Map([['message-1', [{ id: 'image-1', name: 'generated.png' }]]]),
    });
    const { markdownBlocks } = formatConversationExport({
      messages,
      createdAt: '2026-11-19T10:00:00.000Z',
      modelName: 'Modell',
    });
    const markdown = markdownBlocks.map(({ markdown }) => markdown);

    expect(markdown.filter((block) => block.includes('attachment://image-1'))).toHaveLength(1);
    expect(markdown.indexOf('Vorher\n\n![](attachment://image-1)\n\nNachher')).toBeGreaterThan(-1);
    expect(markdown.at(-1)).toContain('Generiert von AIS.chat');
  });
});
