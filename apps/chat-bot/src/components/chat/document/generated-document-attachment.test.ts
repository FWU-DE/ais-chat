// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';

vi.mock('@shared/logging/logging', () => ({ logError: vi.fn() }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/components/common/toast', () => ({ useToast: () => ({ error: vi.fn() }) }));

import { createImageReferences } from './generated-document-attachment';

const bakeGeneratedImage = vi.fn(async (url: string, size: number) => `baked:${size}:${url}`);

describe('createImageReferences', () => {
  it('bakes the AI marker into generated images at the requested size', async () => {
    const references = await createImageReferences({
      content: '![](attachment://file_gen)',
      size: 240,
      fileMapping: new Map([
        [
          'message-1',
          [{ id: 'file_gen', name: 'generated.png', metadata: { generatedImage: true } }],
        ],
      ]),
      bakeGeneratedImage,
    });

    expect(bakeGeneratedImage).toHaveBeenCalledWith('/api/files/file_gen/scaled-image', 240);
    expect(references.get('attachment://file_gen')).toBe(
      'baked:240:/api/files/file_gen/scaled-image',
    );
  });

  it('keeps uploaded images as plain sized URLs', async () => {
    bakeGeneratedImage.mockClear();

    const references = await createImageReferences({
      content: '![](attachment://file_upload)',
      size: 1000,
      messageFileMapping: new Map([
        [
          'message-1',
          [
            {
              id: 'file_upload',
              name: 'Foto.png',
              localUrl: '/api/files/file_upload/scaled-image?width=1&height=1',
            },
          ],
        ],
      ]),
      bakeGeneratedImage,
    });

    expect(bakeGeneratedImage).not.toHaveBeenCalled();
    expect(references.get('attachment://file_upload')).toBe(
      '/api/files/file_upload/scaled-image?width=1000&height=1000',
    );
  });

  it('keeps generated-looking images without the flag plain', async () => {
    bakeGeneratedImage.mockClear();

    const references = await createImageReferences({
      content: '![](attachment://file_unflagged)',
      size: 240,
      fileMapping: new Map([
        ['message-1', [{ id: 'file_unflagged', name: 'generated_image_1.png', metadata: null }]],
      ]),
      bakeGeneratedImage,
    });

    expect(bakeGeneratedImage).not.toHaveBeenCalled();
    expect(references.get('attachment://file_unflagged')).toBe(
      '/api/files/file_unflagged/scaled-image?width=240&height=240',
    );
  });

  it('does not bake a generated image the document does not refer to', async () => {
    bakeGeneratedImage.mockClear();

    const references = await createImageReferences({
      content: 'Nur Text ohne Bild',
      size: 240,
      fileMapping: new Map([
        [
          'message-1',
          [{ id: 'file_other', name: 'generated.png', metadata: { generatedImage: true } }],
        ],
      ]),
      bakeGeneratedImage,
    });

    expect(bakeGeneratedImage).not.toHaveBeenCalled();
    expect(references.size).toBe(0);
  });

  it('skips non-image files', async () => {
    const references = await createImageReferences({
      content: 'Nur Text',
      size: 240,
      fileMapping: new Map([['message-1', [{ id: 'file_doc', name: 'Notes.pdf' }]]]),
      bakeGeneratedImage,
    });

    expect(references.size).toBe(0);
  });
});
