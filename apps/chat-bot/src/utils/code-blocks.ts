import {
  getFileExtension,
  limitFileNameBytes,
} from '@shared/document-generation/document-file-name';
import type { Language } from 'linguist-languages';

const FALLBACK_EXTENSION = '.txt';
const FALLBACK_FILE_NAME = 'code';

type LanguageIndex = {
  extensions: Set<string>;
  fileNames: Set<string>;
  primaryExtensions: Map<string, string>;
};

let languageIndex: Promise<LanguageIndex> | undefined;

// Built from the Linguist data on first use; the data is only loaded when a download is requested.
function getLanguageIndex() {
  languageIndex ??= import('linguist-languages').then((languages) => {
    const index: LanguageIndex = {
      extensions: new Set(),
      fileNames: new Set(),
      primaryExtensions: new Map(),
    };
    for (const language of Object.values(languages) as readonly Language[]) {
      language.extensions?.forEach((extension) => index.extensions.add(extension.toLowerCase()));
      language.filenames?.forEach((fileName) => index.fileNames.add(fileName.toLowerCase()));
      const primaryExtension = language.extensions?.[0];
      if (primaryExtension !== undefined) {
        const names = [language.name, ...(language.aliases ?? [])];
        names.forEach((name) => {
          const key = name.toLowerCase();
          if (!index.primaryExtensions.has(key)) index.primaryExtensions.set(key, primaryExtension);
        });
      }
    }
    return index;
  });
  languageIndex.catch(() => {
    languageIndex = undefined;
  });
  return languageIndex;
}

function isKnownFileName(index: LanguageIndex, fileName: string) {
  const lowerCased = fileName.toLowerCase();
  return index.fileNames.has(lowerCased) || index.extensions.has(getFileExtension(lowerCased));
}

function getLanguageExtension(index: LanguageIndex, language: string | undefined) {
  const token = language?.toLowerCase();
  if (token === undefined) return FALLBACK_EXTENSION;
  const extension = index.primaryExtensions.get(token) ?? `.${token}`;
  return extension === FALLBACK_EXTENSION || index.extensions.has(extension)
    ? extension
    : FALLBACK_EXTENSION;
}

// A title that is a known file name is used as is, any other title gets the extension of the
// code block's language, without a title the name is generic.
export async function getCodeFileName({ language, title }: { language?: string; title?: string }) {
  const index = await getLanguageIndex();
  const extension = getLanguageExtension(index, language);

  if (title === undefined) {
    return `${FALLBACK_FILE_NAME}${extension}`;
  }
  return limitFileNameBytes(isKnownFileName(index, title) ? title : `${title}${extension}`);
}
