import { describe, expect, it } from 'vitest';

import type { ChatMessage } from '@/types/chat';

import { getChatImageAlt, getConversationImages } from './conversation-images';

const generatedStep = (fileId: string, failed = false) =>
  ({
    kind: 'tool',
    id: `call-${fileId}`,
    tool: 'generate_image',
    generatedImageId: fileId,
    failed,
  }) as NonNullable<ChatMessage['activitySteps']>[number];

const answer = (...steps: NonNullable<ChatMessage['activitySteps']>): ChatMessage =>
  ({ id: 'answer-1', role: 'assistant', content: '', activitySteps: steps }) as ChatMessage;

describe('getConversationImages', () => {
  it('finds a generated image from the activity step before any file is mapped', () => {
    const images = getConversationImages({ messages: [answer(generatedStep('file_1'))] });

    expect(images.get('attachment://file_1')).toMatchObject({ id: 'file_1', generated: true });
  });

  it('gives a generated image of a shared chat the URL scoped to the session', () => {
    const imageUrl = (file: { id: string }) => `/session/${file.id}`;

    const images = getConversationImages({
      messages: [answer(generatedStep('file_1'))],
      imageUrl,
    });

    expect(images.get('attachment://file_1')?.localUrl).toBe('/session/file_1');
  });

  it('leaves the URL empty without a scoped URL, as in the normal chat', () => {
    const images = getConversationImages({ messages: [answer(generatedStep('file_1'))] });

    expect(images.get('attachment://file_1')?.localUrl).toBeUndefined();
  });

  it('ignores a failed image step', () => {
    const images = getConversationImages({
      messages: [answer(generatedStep('file_1', true))],
      imageUrl: (file) => `/session/${file.id}`,
    });

    expect(images.size).toBe(0);
  });

  it('keeps the scoped URL and marks the image as generated when the file arrives later', () => {
    const imageUrl = (file: { id: string }) => `/session/${file.id}`;
    const fileMapping = new Map([
      ['answer-1', [{ id: 'file_1', name: 'generated.png', metadata: { generatedImage: true } }]],
    ]);

    const images = getConversationImages({
      messages: [answer(generatedStep('file_1'))],
      fileMapping,
      imageUrl,
    });

    expect(images.get('attachment://file_1')).toMatchObject({
      id: 'file_1',
      generated: true,
      localUrl: '/session/file_1',
    });
  });

  it('recognizes a generated image after a reload from the file metadata alone', () => {
    const previews = new Map([
      [
        'answer-1',
        [
          {
            id: 'file_1',
            name: 'generated.png',
            localUrl: '/session/file_1',
            metadata: { generatedImage: true },
          },
        ],
      ],
    ]);

    const images = getConversationImages({
      messages: [{ id: 'answer-1', role: 'assistant', content: '' } as ChatMessage],
      previews,
    });

    expect(images.get('attachment://file_1')?.generated).toBe(true);
  });

  it('does not treat an upload as generated', () => {
    const previews = new Map([
      ['message-1', [{ id: 'upload', name: 'photo.png', localUrl: '/session/upload' }]],
    ]);

    const images = getConversationImages({
      messages: [{ id: 'message-1', role: 'user', content: '' } as ChatMessage],
      previews,
    });

    expect(images.get('attachment://upload')?.generated).toBe(false);
  });
});

describe('getChatImageAlt', () => {
  it('uses the description of the answer, trimmed to 200 characters', () => {
    const image = { id: 'file_1', generated: true };

    expect(getChatImageAlt('  Ein Wald  ', image, 'Generiertes Bild')).toBe('Ein Wald');
    expect(getChatImageAlt('x'.repeat(300), image, 'Generiertes Bild')).toHaveLength(200);
  });

  it('falls back to the translated text for a generated image and to the name for an upload', () => {
    expect(getChatImageAlt('  ', { id: 'a', generated: true }, 'Generated image')).toBe(
      'Generated image',
    );
    expect(getChatImageAlt(undefined, { id: 'b', generated: false, name: 'photo.png' }, 'x')).toBe(
      'photo.png',
    );
  });
});
