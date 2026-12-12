// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ bakeAiBadge: vi.fn() }));

vi.mock('@/utils/images/bake-ai-badge', () => ({ bakeAiBadge: mocks.bakeAiBadge }));
vi.mock('@/assets/ai-badge.png', () => ({ default: { src: '/ai-badge.png' } }));

import { defaultConversationImageUrl } from '@/utils/document-generation/conversation-export/conversation-export';

import { createGeneratedImageReferences } from './generated-image-references';

describe('createGeneratedImageReferences', () => {
  beforeEach(() => {
    mocks.bakeAiBadge.mockReset();
    mocks.bakeAiBadge.mockResolvedValue(new Blob(['baked'], { type: 'image/png' }));
  });

  it('maps a generated image to its baked data URL at max size', async () => {
    const references = await createGeneratedImageReferences({
      messages: [{ id: 'message-1' }],
      fileMapping: new Map([
        [
          'message-1',
          [{ id: 'file_abc', name: 'generated.png', metadata: { generatedImage: true } }],
        ],
      ]),
      imageUrl: defaultConversationImageUrl,
    });

    expect(mocks.bakeAiBadge).toHaveBeenCalledWith(
      expect.stringContaining('/api/files/file_abc/scaled-image?'),
      '/ai-badge.png',
    );
    const { href } = new URL(mocks.bakeAiBadge.mock.calls[0]![0] as string, 'http://localhost');
    expect(new URL(href).searchParams.get('width')).toBe('1000');
    expect(new URL(href).searchParams.get('height')).toBe('1000');
    expect(references.get('attachment://file_abc')).toMatch(/^data:image\/png;base64,/);
  });

  it('skips uploaded images', async () => {
    const references = await createGeneratedImageReferences({
      messages: [{ id: 'message-1' }],
      fileMapping: new Map([
        ['message-1', [{ id: 'file_upload', name: 'Foto.png', metadata: null }]],
      ]),
      imageUrl: defaultConversationImageUrl,
    });

    expect(mocks.bakeAiBadge).not.toHaveBeenCalled();
    expect(references.size).toBe(0);
  });

  it('skips generated-looking images without the generated flag', async () => {
    const references = await createGeneratedImageReferences({
      messages: [{ id: 'message-1' }],
      fileMapping: new Map([
        [
          'message-1',
          [
            {
              id: 'file_unflagged',
              name: 'generated_image_1.png',
              metadata: { generatedImage: false },
            },
            { id: 'file_no_metadata', name: 'generated_image_2.png' },
          ],
        ],
      ]),
      imageUrl: defaultConversationImageUrl,
    });

    expect(mocks.bakeAiBadge).not.toHaveBeenCalled();
    expect(references.size).toBe(0);
  });

  it('bakes a flagged image even when the content does not reference it', async () => {
    const references = await createGeneratedImageReferences({
      messages: [{ id: 'message-1' }],
      fileMapping: new Map([
        [
          'message-1',
          [{ id: 'file_abc', name: 'generated.png', metadata: { generatedImage: true } }],
        ],
      ]),
      imageUrl: defaultConversationImageUrl,
    });

    expect(mocks.bakeAiBadge).toHaveBeenCalledTimes(1);
    expect(references.has('attachment://file_abc')).toBe(true);
  });
});
