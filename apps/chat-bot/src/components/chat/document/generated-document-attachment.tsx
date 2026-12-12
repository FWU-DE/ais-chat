'use client';

import { PPTX_IMAGE_SIZE } from '@shared/document-generation/constants';
import {
  type DocumentImageReferences,
  getDocumentAttachmentReference,
} from '@shared/document-generation/document-images';
import { logError } from '@shared/logging/logging';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useToast } from '@/components/common/toast';
import type { AiActivityDocument } from '@/types/ai-activity';
import { createGeneratedDocumentBlob, type DocumentSource } from '@/utils/document-generation';
import { downloadFileFromBlob } from '@/utils/files/blob-download';
import { bakeGeneratedImageDataUrl } from '@/utils/files/generated-image-references';
import { isImageFile } from '@/utils/files/generic';

import DisplayFileAttachment from '../display-file-attachment';

type DocumentImageFile = {
  id: string;
  name: string;
  localUrl?: string;
  metadata?: Record<string, unknown> | null;
};

function isGeneratedDocumentImage(file: DocumentImageFile) {
  return file.metadata?.generatedImage === true;
}

const DEFAULT_IMAGE_SIZE = 240;

// Blob URLs of local uploads are full size; server URLs (incl. shared chats) get the requested size.
function withImageSize(url: string, size: number) {
  if (!url.startsWith('/')) {
    return url;
  }
  const parsed = new URL(url, window.location.origin);
  parsed.searchParams.set('width', String(size));
  parsed.searchParams.set('height', String(size));
  return `${parsed.pathname}${parsed.search}`;
}

export async function createImageReferences({
  content,
  size,
  fileMapping,
  messageFileMapping,
  bakeGeneratedImage,
}: {
  content: string;
  size: number;
  fileMapping?: ReadonlyMap<string, readonly DocumentImageFile[]>;
  messageFileMapping?: ReadonlyMap<string, readonly DocumentImageFile[]>;
  bakeGeneratedImage: (url: string, size: number) => Promise<string>;
}): Promise<DocumentImageReferences> {
  // Only images the document refers to are fetched, so unrelated images cannot fail the download.
  const imageFiles = [...(fileMapping?.values() ?? []), ...(messageFileMapping?.values() ?? [])]
    .flat()
    .filter(
      (file) => isImageFile(file.name) && content.includes(getDocumentAttachmentReference(file.id)),
    );

  const entries = await Promise.all(
    imageFiles.map(async (file) => {
      const url = file.localUrl ?? `/api/files/${file.id}/scaled-image`;
      const target = isGeneratedDocumentImage(file)
        ? await bakeGeneratedImage(url, size)
        : withImageSize(url, size);
      return [getDocumentAttachmentReference(file.id), target] as const;
    }),
  );

  return new Map(entries);
}

export function GeneratedDocumentAttachment({
  toolCallId,
  document,
  fileName,
  fileMapping,
  messageFileMapping,
  documentSource,
}: {
  toolCallId: string;
  document: AiActivityDocument;
  fileName: string;
  fileMapping?: ReadonlyMap<string, readonly DocumentImageFile[]>;
  messageFileMapping?: ReadonlyMap<string, readonly DocumentImageFile[]>;
  documentSource: DocumentSource;
}) {
  const tCommon = useTranslations('common');
  const tFiles = useTranslations('file-interaction');
  const toast = useToast();
  const [isDownloading, setIsDownloading] = useState(false);

  async function handleDownload() {
    setIsDownloading(true);
    try {
      downloadFileFromBlob(
        await createGeneratedDocumentBlob(
          document.content,
          document.format,
          await createImageReferences({
            content: document.content,
            size: document.format === 'pptx' ? PPTX_IMAGE_SIZE : DEFAULT_IMAGE_SIZE,
            fileMapping,
            messageFileMapping,
            bakeGeneratedImage: bakeGeneratedImageDataUrl,
          }),
          {
            title: document.title,
            pdfDocument: { ...documentSource, toolCallId },
          },
        ),
        fileName,
      );
    } catch (error) {
      logError('Generated document could not be created', error, { format: document.format });
      toast.error(tFiles('toasts.download-error'));
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <DisplayFileAttachment
      fileName={fileName}
      status={isDownloading ? 'uploading' : 'processed'}
      onDownload={handleDownload}
      downloadDisabled={isDownloading}
      downloadLabel={tCommon('document.download', { fileName })}
    />
  );
}
