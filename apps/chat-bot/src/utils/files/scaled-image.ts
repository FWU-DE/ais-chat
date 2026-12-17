import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';

export function getScaledImageUrl(
  fileId: string,
  width = MAX_SCALED_IMAGE_DIMENSION,
  height = width,
) {
  return `/api/files/${encodeURIComponent(fileId)}/scaled-image?width=${width}&height=${height}`;
}

/** Preserve shared-chat access parameters and reuse local previews as they are. */
export function getImageUrlAtSize(
  fileId: string,
  localUrl: string | undefined,
  size = MAX_SCALED_IMAGE_DIMENSION,
) {
  if (!localUrl) return getScaledImageUrl(fileId, size);
  if (!localUrl.startsWith('/')) return localUrl;

  const [path, query] = localUrl.split('?');
  const params = new URLSearchParams(query);
  params.set('width', String(size));
  params.set('height', String(size));
  return `${path}?${params}`;
}
