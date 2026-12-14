export function createImageCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Failed to create image canvas context');
  return { canvas, context };
}

export function drawImageToCanvas(
  image: HTMLImageElement | ImageBitmap,
  width = 'naturalWidth' in image ? image.naturalWidth : image.width,
  height = 'naturalHeight' in image ? image.naturalHeight : image.height,
) {
  const target = createImageCanvas(width, height);
  target.context.drawImage(image, 0, 0, target.canvas.width, target.canvas.height);
  return target;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = 'image/png',
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Failed to encode image'))),
      type,
      quality,
    );
  });
}
