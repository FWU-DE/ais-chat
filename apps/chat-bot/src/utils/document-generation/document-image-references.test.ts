// @vitest-environment jsdom

import { htmlToBlob } from '@shared/document-generation/html/html-builder';
import { afterEach, expect, it, vi } from 'vitest';

import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

import { createDocumentImageReferences } from './document-image-references';

vi.mock('@/utils/images/bake-ai-badge', () => ({ bakeAiBadge: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ['/shared/image?session=demo&width=240', '/shared/image?session=demo&width=1000&height=1000'],
  ['blob:local-preview', 'blob:local-preview'],
])(
  'marks only the embedded generated image using its scoped preview %s',
  async (localUrl, expected) => {
    const references = createDocumentImageReferences(
      new Map([
        ['attachment://one', { id: 'one', generated: true }],
        ['attachment://two', { id: 'two', generated: true, localUrl }],
      ]),
      'html',
    );
    expect(bakeAiBadge).not.toHaveBeenCalled();
    vi.mocked(bakeAiBadge).mockResolvedValue(new Blob(['marked'], { type: 'image/png' }));
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close: vi.fn() }));

    const html = await htmlToBlob(
      '<code>attachment://one</code><img src="attachment://two">',
      references,
    );

    expect(await html.text()).toContain(`<img src="data:image/png;base64,${btoa('marked')}">`);
    expect(bakeAiBadge).toHaveBeenCalledExactlyOnceWith(expected);
  },
);

it('preserves local upload previews and sizes server URLs for slides', () => {
  const references = createDocumentImageReferences(
    new Map([
      ['attachment://photo', { id: 'photo', generated: false, localUrl: 'blob:local-preview' }],
      [
        'attachment://shared',
        { id: 'shared', generated: false, localUrl: '/shared/image?session=1&width=1' },
      ],
    ]),
    'pptx',
  );

  expect(references).toEqual(
    new Map([
      ['attachment://photo', 'blob:local-preview'],
      ['attachment://shared', '/shared/image?session=1&width=1000&height=1000'],
    ]),
  );
});
