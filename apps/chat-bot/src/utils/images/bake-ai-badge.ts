const AI_BADGE_SIZE_PX = 56;
const AI_BADGE_PADDING_PX = 28;

export async function bakeAiBadge(sourceUrl: string, badgeSrc: string): Promise<Blob> {
  const [sourceImage, badgeImage] = await Promise.all([loadImage(sourceUrl), loadImage(badgeSrc)]);

  const canvas = document.createElement('canvas');
  canvas.width = sourceImage.naturalWidth;
  canvas.height = sourceImage.naturalHeight;
  const shorterDimension = Math.min(canvas.width, canvas.height);
  const badgeSize = Math.max(1, Math.min(AI_BADGE_SIZE_PX, Math.round(shorterDimension * 0.16)));
  const badgePadding = Math.min(AI_BADGE_PADDING_PX, Math.round(shorterDimension * 0.08));
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error('Could not get canvas context');
  }

  ctx.drawImage(sourceImage, 0, 0);
  ctx.drawImage(
    badgeImage,
    canvas.width - badgeSize - badgePadding,
    canvas.height - badgeSize - badgePadding,
    badgeSize,
    badgeSize,
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob !== null) {
        resolve(blob);
      } else {
        reject(new Error('Failed to create image blob'));
      }
    }, 'image/png');
  });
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
