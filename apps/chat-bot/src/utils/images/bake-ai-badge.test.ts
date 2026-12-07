import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class MockImage {
  naturalWidth: number;
  naturalHeight: number;
  crossOrigin: string | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  protected imageSource = '';

  constructor() {
    this.naturalWidth = this.imageSource === 'badge.png' ? 150 : 768;
    this.naturalHeight = this.imageSource === 'badge.png' ? 150 : 512;
  }

  set src(value: string) {
    this.imageSource = value;
    this.naturalWidth = value === 'badge.png' ? 150 : 768;
    this.naturalHeight = value === 'badge.png' ? 150 : 512;
    queueMicrotask(() => this.onload?.());
  }

  get src() {
    return this.imageSource;
  }
}

describe('bakeAiBadge', () => {
  const drawImage = vi.fn<(image: CanvasImageSource, ...coordinates: number[]) => void>();
  const toBlob = vi.fn<(callback: BlobCallback, type?: string) => void>();
  const createElement = vi.fn(() => canvas);
  const getContext = vi.fn();
  const context = { drawImage } as unknown as CanvasRenderingContext2D;
  const canvas = {
    width: 0,
    height: 0,
    getContext,
    toBlob,
  } as unknown as HTMLCanvasElement;

  beforeEach(() => {
    drawImage.mockReset();
    toBlob.mockReset();
    createElement.mockReset().mockReturnValue(canvas);
    getContext.mockReset().mockReturnValue(context);
    vi.stubGlobal('window', { Image: MockImage });
    vi.stubGlobal('document', { createElement });
    toBlob.mockImplementation((callback) =>
      callback(new Blob(['watermarked'], { type: 'image/png' })),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('places the exact badge at the scaled-image size and padding', async () => {
    const { bakeAiBadge } = await import('./bake-ai-badge');

    await expect(bakeAiBadge('/generated.png', 'badge.png')).resolves.toBeInstanceOf(Blob);

    expect(canvas.width).toBe(768);
    expect(canvas.height).toBe(512);
    expect(drawImage).toHaveBeenNthCalledWith(1, expect.any(MockImage), 0, 0);
    expect(drawImage).toHaveBeenNthCalledWith(2, expect.any(MockImage), 684, 428, 56, 56);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png');
  });

  it('scales the badge and padding down for smaller images', async () => {
    class SmallImage extends MockImage {
      constructor() {
        super();
        this.naturalWidth = 200;
        this.naturalHeight = 100;
      }

      override set src(value: string) {
        this.imageSource = value;
        this.naturalWidth = 200;
        this.naturalHeight = 100;
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('window', { Image: SmallImage });
    const { bakeAiBadge } = await import('./bake-ai-badge');

    await bakeAiBadge('/small.png', 'badge.png');

    expect(drawImage).toHaveBeenNthCalledWith(2, expect.any(SmallImage), 176, 76, 16, 16);
  });

  it('rejects if a source or badge image cannot be loaded', async () => {
    class BrokenImage extends MockImage {
      override set src(_value: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('window', { Image: BrokenImage });
    const { bakeAiBadge } = await import('./bake-ai-badge');

    await expect(bakeAiBadge('/broken.png', 'badge.png')).rejects.toThrow('Failed to load image');
  });

  it('rejects when the canvas cannot provide a 2D context', async () => {
    getContext.mockReturnValue(null);
    const { bakeAiBadge } = await import('./bake-ai-badge');

    await expect(bakeAiBadge('/generated.png', 'badge.png')).rejects.toThrow(
      'Could not get canvas context',
    );
  });

  it('rejects when the canvas fails to encode a PNG', async () => {
    toBlob.mockImplementation((callback) => callback(null));
    const { bakeAiBadge } = await import('./bake-ai-badge');

    await expect(bakeAiBadge('/generated.png', 'badge.png')).rejects.toThrow(
      'Failed to create image blob',
    );
  });
});
