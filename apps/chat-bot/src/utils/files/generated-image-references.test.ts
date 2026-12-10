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
      messages: [{ id: 'message-1', content: '![](attachment://file_abc)' }],
      fileMapping: new Map([['message-1', [{ id: 'file_abc', name: 'generated.png' }]]]),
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

  it('skips uploaded images that are not referenced in the content', async () => {
    const references = await createGeneratedImageReferences({
      messages: [{ id: 'message-1', content: 'Hallo' }],
      fileMapping: new Map([['message-1', [{ id: 'file_upload', name: 'Foto.png' }]]]),
      imageUrl: defaultConversationImageUrl,
    });

    expect(mocks.bakeAiBadge).not.toHaveBeenCalled();
    expect(references.size).toBe(0);
  });
});
