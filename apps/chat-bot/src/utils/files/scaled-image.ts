import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';

export function getScaledImageUrl(
  fileId: string,
  width = MAX_SCALED_IMAGE_DIMENSION,
  height = width,
) {
  return `/api/files/${encodeURIComponent(fileId)}/scaled-image?width=${width}&height=${height}`;
}
