import { canvasToBlob, createImageCanvas } from '@shared/utils/canvas';
import { convertToPixelCrop, PercentCrop, PixelCrop } from 'react-image-crop';

export type CompressionOptions =
  | { quality: number }
  | { maxWidth: number }
  | { maxHeight: number }
  | { maxWidth: number; maxHeight: number };

export async function getCompressedImageBlob(
  source: HTMLImageElement | HTMLCanvasElement,
  options?: CompressionOptions,
): Promise<Blob> {
  const { newWidth, newHeight, quality } = processOptions(source, options);
  const { canvas, context } = createImageCanvas(newWidth, newHeight);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  context.drawImage(source, 0, 0, newWidth, newHeight);

  return canvasToBlob(canvas, 'image/webp', quality);
}

type ImageSize = Pick<HTMLImageElement, 'width' | 'height'>;

function processOptions(image: ImageSize, options?: CompressionOptions) {
  const defaultQuality = 1;
  let quality = defaultQuality;
  let newWidth = image.width;
  let newHeight = image.height;

  if (options) {
    if ('quality' in options) {
      quality = validateQuality(options.quality);
    }

    const dimensions = calculateDimensions(image, options);
    if (dimensions) {
      newWidth = dimensions.width;
      newHeight = dimensions.height;
    }
  }

  return { newWidth, newHeight, quality };
}

function calculateDimensions(
  image: ImageSize,
  options: CompressionOptions,
): { width: number; height: number } | null {
  const originalWidth = image.width;
  const originalHeight = image.height;

  if ('maxWidth' in options && 'maxHeight' in options) {
    const widthRatio = options.maxWidth / originalWidth;
    const heightRatio = options.maxHeight / originalHeight;
    const ratio = Math.min(widthRatio, heightRatio);

    return {
      width: Math.round(originalWidth * ratio),
      height: Math.round(originalHeight * ratio),
    };
  } else if ('maxWidth' in options) {
    const ratio = options.maxWidth / originalWidth;

    return {
      width: Math.round(originalWidth * ratio),
      height: Math.round(originalHeight * ratio),
    };
  } else if ('maxHeight' in options) {
    const ratio = options.maxHeight / originalHeight;

    return {
      width: Math.round(originalWidth * ratio),
      height: Math.round(originalHeight * ratio),
    };
  }

  return null;
}

function validateQuality(quality: number): number {
  if (quality < 0 || quality > 1) {
    throw new Error('Quality must be a number between 0 and 1.');
  }

  return quality;
}

export async function getCroppedImageBlob(
  image: HTMLImageElement,
  crop: PixelCrop,
  compressionOptions?: CompressionOptions,
): Promise<Blob> {
  if (!image || !crop.width || !crop.height) {
    throw new Error('Image or crop data is missing');
  }
  const croppedCanvas = createCroppedCanvas(image, crop);
  return await getCompressedImageBlob(croppedCanvas, compressionOptions);
}

function createCroppedCanvas(image: HTMLImageElement, crop: PixelCrop): HTMLCanvasElement {
  const scaleX = image.naturalWidth / image.width;
  const scaleY = image.naturalHeight / image.height;

  const { canvas, context } = createImageCanvas(crop.width * scaleX, crop.height * scaleY);
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.drawImage(
    image,
    crop.x * scaleX,
    crop.y * scaleY,
    crop.width * scaleX,
    crop.height * scaleY,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  return canvas;
}

export function getConvertedPixelCrop(
  image: HTMLImageElement,
  percentCrop: PercentCrop,
): PixelCrop {
  const { width, height } = image;
  return convertToPixelCrop(percentCrop, width, height);
}
