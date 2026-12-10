// Markdown image whose target is an uploaded attachment, e.g. `![](attachment://<fileId>)`.
const GENERATED_IMAGE_PATTERN = /!\[[^\]]*\]\(\s*attachment:\/\/[^)]*\)/g;

// Replaces each generated image with `label` at its position; an empty label removes it.
export function replaceGeneratedImages(markdown: string, label: string) {
  return markdown.replace(GENERATED_IMAGE_PATTERN, label);
}
