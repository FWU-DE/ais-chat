// Fenced code, inline code and generated images (`![](attachment://<fileId>)`), matched in document order.
// Code is matched only so that it can be skipped; images inside code stay unchanged.
const CODE_OR_GENERATED_IMAGE_PATTERN =
  /(`+|~{3,})[\s\S]*?\1|!\[[^\]]*\]\(\s*attachment:\/\/[^)]*\)/g;

// Replaces each generated image with `label` at its position; an empty label removes it.
export function replaceGeneratedImages(markdown: string, label: string) {
  return markdown.replace(CODE_OR_GENERATED_IMAGE_PATTERN, (match) =>
    match.startsWith('!') ? label : match,
  );
}
