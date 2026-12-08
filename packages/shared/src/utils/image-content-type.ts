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
