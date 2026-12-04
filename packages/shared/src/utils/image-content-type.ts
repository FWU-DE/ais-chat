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
