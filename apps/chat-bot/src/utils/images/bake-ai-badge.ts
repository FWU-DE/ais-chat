import { canvasToBlob, drawImageToCanvas } from '@shared/utils/canvas';

import aiBadgeUrl from '@/assets/ai-badge.svg?url';

const AI_BADGE_SIZE_PX = 64;
const AI_BADGE_PADDING_PX = 24;

export async function bakeAiBadge(sourceUrl: string): Promise<Blob> {
  const [sourceImage, badgeImage] = await Promise.all([
    loadImage(sourceUrl),
    loadImage(aiBadgeUrl),
  ]);
  const { canvas, context } = drawImageToCanvas(sourceImage);
  context.drawImage(
    badgeImage,
    canvas.width - AI_BADGE_SIZE_PX - AI_BADGE_PADDING_PX,
    canvas.height - AI_BADGE_SIZE_PX - AI_BADGE_PADDING_PX,
    AI_BADGE_SIZE_PX,
    AI_BADGE_SIZE_PX,
  );

  return canvasToBlob(canvas);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}
