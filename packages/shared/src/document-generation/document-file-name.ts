// Browsers sanitize the name of a download, but Chromium silently saves nothing above ~245 bytes.
const MAX_FILE_NAME_BYTES = 200;

export function getFileExtension(fileName: string) {
  const dotIndex = fileName.lastIndexOf('.');
  return dotIndex === -1 ? '' : fileName.slice(dotIndex);
}

export function limitFileNameBytes(fileName: string) {
  const encoder = new TextEncoder();
  if (encoder.encode(fileName).length <= MAX_FILE_NAME_BYTES) return fileName;

  const extension = getFileExtension(fileName);
  const stem = Array.from(fileName.slice(0, fileName.length - extension.length));
  while (encoder.encode(stem.join('') + extension).length > MAX_FILE_NAME_BYTES) stem.pop();
  return stem.join('') + extension;
}

// Titles that are empty after cleaning (e.g. only `../`) fall back to `fallbackName`.
export function createFileName({
  title,
  extension,
  fallbackName,
}: {
  title: string | undefined;
  extension: string;
  fallbackName: string;
}) {
  const stem = (title ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');

  return limitFileNameBytes(`${stem || fallbackName}${extension}`);
}
