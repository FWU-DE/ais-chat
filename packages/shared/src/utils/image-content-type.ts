/** Bare file extensions that uploads may be stored with instead of a MIME type. */
export const IMAGE_FILE_EXTENSIONS = ['jpg', 'jpeg', 'svg', 'png', 'webp'] as const;

export function getImageContentType(type: string): string {
  const normalized = type.toLowerCase();
  if (normalized.startsWith('image/')) {
    return normalized;
  }

  switch (normalized) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'svg':
      return 'image/svg+xml';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

const IMAGE_FORMAT_ALIASES: Record<string, string> = {
  jpg: 'jpeg',
  jpe: 'jpeg',
};

/**
 * Comparison key for image formats. Aliases such as "jpg" and "jpe" map to "image/jpeg",
 * so model support lists and input MIME types can be compared directly.
 */
export function normalizeImageFormat(format: string): string {
  const normalized = format.trim().toLowerCase();
  const subtype = normalized.startsWith('image/') ? normalized.slice('image/'.length) : normalized;
  if (!subtype) {
    return '';
  }
  return `image/${IMAGE_FORMAT_ALIASES[subtype] ?? subtype}`;
}
