export const GENERATED_DOCUMENT_FORMATS = ['docx', 'pdf', 'html', 'pptx'] as const;

export type GeneratedDocumentFormat = (typeof GENERATED_DOCUMENT_FORMATS)[number];

export const MAX_FILE_NAME_LENGTH = 80;

export const DOCUMENT_IMAGE_SIZE = 240;

// Slides show images much larger than pages do, so they need a higher resolution.
export const PPTX_IMAGE_SIZE = 1000;
