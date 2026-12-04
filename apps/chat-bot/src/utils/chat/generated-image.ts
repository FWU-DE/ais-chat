export const GENERATED_IMAGE_FILE_ID_PATTERN = /^file_generated_[A-Za-z0-9_-]+$/;

export function getGeneratedImageFileIds(fileIds: Iterable<string>): Set<string> {
  return new Set([...fileIds].filter((fileId) => GENERATED_IMAGE_FILE_ID_PATTERN.test(fileId)));
}

export function replaceGeneratedImageMarkdown(
  content: string,
  fileIds: ReadonlySet<string>,
  replacement: (alt: string, fileId: string) => string,
): string {
  return content.replace(
    /!\[((?:\\.|[^\\\]])*)\]\(attachment:\/\/([^\s)]+)\)/g,
    (markdown, alt: string, encodedFileId: string) => {
      let fileId: string;
      try {
        fileId = decodeURIComponent(encodedFileId);
      } catch {
        return markdown;
      }
      return fileIds.has(fileId) && GENERATED_IMAGE_FILE_ID_PATTERN.test(fileId)
        ? replacement(alt.replace(/\\([\\[\]])/g, '$1'), fileId)
        : markdown;
    },
  );
}
