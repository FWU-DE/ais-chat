import { describe, expect, it } from 'vitest';

import { createConversationExportMessages, formatConversationExport } from './conversation-export';

describe('formatConversationExport', () => {
  it('uses the image URL as the Markdown destination', () => {
    const { markdownBlocks } = formatConversationExport({
      messages: [
        {
          id: '1',
          role: 'user',
          content: 'Hallo',
          images: [{ alt: 'Mein Foto.PNG', url: 'https://example.com/image.png' }],
        },
      ],
      createdAt: '2026-11-19T10:00:00.000Z',
      modelName: 'Modell',
    });

    expect(markdownBlocks.map(({ markdown }) => markdown)).toContain(
      '![Mein Foto.PNG](https://example.com/image.png)',
    );
  });

  it('encodes parentheses in image destinations', () => {
    const { markdownBlocks } = formatConversationExport({
      messages: [
        {
          id: '1',
          role: 'user',
          content: 'Hallo',
          images: [{ alt: 'images (1).jpg', url: 'https://example.com/images (1).jpg' }],
        },
      ],
      createdAt: '2026-11-19T10:00:00.000Z',
      modelName: 'Modell',
    });

    expect(markdownBlocks.map(({ markdown }) => markdown)).toContain(
      '![images (1).jpg](https://example.com/images%20%281%29.jpg)',
    );
  });

  it('formats the conversation title and assistant heading', () => {
    const { markdownBlocks } = formatConversationExport({
      messages: [{ id: '1', role: 'assistant', content: 'Antwort', images: [] }],
      createdAt: '2026-11-19T10:00:00.000Z',
      modelName: 'Modell',
      conversationTitle: 'Meine Konversation',
    });

    expect(markdownBlocks.map(({ markdown }) => markdown)).toContain(
      '# Konversation: Meine Konversation',
    );
    expect(markdownBlocks.map(({ markdown }) => markdown)).toContain('### AIS.chat:');
  });
});

describe('createConversationExportMessages', () => {
  it('maps uploaded images and excludes non-image files', () => {
    const messages = createConversationExportMessages({
      messages: [{ id: 'message-1', role: 'user', content: 'Hallo' }],
      fileMapping: new Map([
        [
          'message-1',
          [
            { id: 'image-1', name: 'Foto.png' },
            { id: 'file-1', name: 'Notizen.pdf' },
          ],
        ],
      ]),
      imageUrl: (file) => `/preview/${file.id}`,
    });

    expect(messages).toEqual([
      {
        id: 'message-1',
        role: 'user',
        content: 'Hallo',
        images: [{ alt: 'Foto.png', url: '/preview/image-1' }],
      },
    ]);
  });
});

describe('formatConversationExport', () => {
  it('encodes parentheses in uploaded image destinations', () => {
    const { markdownBlocks } = formatConversationExport({
      messages: [
        {
          id: '1',
          role: 'user',
          content: 'Hallo',
          images: [{ alt: 'Mein Foto.PNG', url: 'https://example.com/image.png' }],
        },
      ],
      createdAt: '2026-11-19T10:00:00.000Z',
      modelName: 'Modell',
    });

    expect(markdownBlocks.map(({ markdown }) => markdown)).toContain(
      '![Mein Foto.PNG](https://example.com/image.png)',
    );
  });

  it('encodes parentheses in image destinations', () => {
    const { markdownBlocks } = formatConversationExport({
      messages: [
        {
          id: '1',
          role: 'user',
          content: 'Hallo',
          images: [{ alt: 'images (1).jpg', url: 'https://example.com/images (1).jpg' }],
        },
      ],
      createdAt: '2026-11-19T10:00:00.000Z',
      modelName: 'Modell',
    });

    expect(markdownBlocks.map(({ markdown }) => markdown)).toContain(
      '![images (1).jpg](https://example.com/images%20%281%29.jpg)',
    );
  });

  it('formats the conversation title and assistant heading', () => {
    const { markdownBlocks } = formatConversationExport({
      messages: [{ id: '1', role: 'assistant', content: 'Antwort', images: [] }],
      createdAt: '2026-11-19T10:00:00.000Z',
      modelName: 'Modell',
      conversationTitle: 'Meine Konversation',
    });

    expect(markdownBlocks.map(({ markdown }) => markdown)).toContain(
      '# Konversation: Meine Konversation',
    );
    expect(markdownBlocks.map(({ markdown }) => markdown)).toContain('### AIS.chat:');
  });
});

describe('createConversationExportMessages', () => {
  it('maps uploaded images and excludes non-image files', () => {
    const messages = createConversationExportMessages({
      messages: [{ id: 'message-1', role: 'user', content: 'Hallo' }],
      fileMapping: new Map([
        [
          'message-1',
          [
            { id: 'image-1', name: 'Foto.png' },
            { id: 'file-1', name: 'Notizen.pdf' },
          ],
        ],
      ]),
      imageUrl: (file) => `/preview/${file.id}`,
    });

    expect(messages).toEqual([
      {
        id: 'message-1',
        role: 'user',
        content: 'Hallo',
        images: [{ alt: 'Foto.png', url: '/preview/image-1' }],
      },
    ]);
  });
});
