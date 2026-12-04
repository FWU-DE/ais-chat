'use client';

import { logError } from '@shared/logging/logging';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useToast } from '@/components/common/toast';
import type { AiActivityDocument } from '@/types/ai-activity';
import { downloadFileFromBlob } from '@/utils/files/blob-download';
import {
  type DocumentImageReferences,
  getDocumentAttachmentReference,
} from '@/utils/files/document-images';
import {
  createGeneratedDocumentBlob,
  type SharedChatDocumentContext,
} from '@/utils/files/generated-document';
import { PPTX_IMAGE_SIZE } from '@/utils/files/generated-document-format';
import { isImageFile } from '@/utils/files/generic';

import DisplayFileAttachment from '../display-file-attachment';

type DocumentImageFile = {
  id: string;
  name: string;
  localUrl?: string;
};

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

function createImageReferences(
  size: number,
  fileMapping?: ReadonlyMap<string, readonly DocumentImageFile[]>,
  messageFileMapping?: ReadonlyMap<string, readonly DocumentImageFile[]>,
): DocumentImageReferences {
  const imageReferences = new Map<string, string>();
  for (const files of [fileMapping?.values(), messageFileMapping?.values()]) {
    for (const fileList of files ?? []) {
      for (const file of fileList) {
        if (!isImageFile(file.name)) {
          continue;
        }
        imageReferences.set(
          getDocumentAttachmentReference(file.id),
          withImageSize(file.localUrl ?? `/api/files/${file.id}/scaled-image`, size),
        );
      }
    }
  }
  return imageReferences;
}

export function GeneratedDocumentAttachment({
  toolCallId,
  document,
  fileName,
  fileMapping,
  messageFileMapping,
  conversationId,
  sharedChat,
}: {
  toolCallId: string;
  document: AiActivityDocument;
  fileName: string;
  fileMapping?: ReadonlyMap<string, readonly DocumentImageFile[]>;
  messageFileMapping?: ReadonlyMap<string, readonly DocumentImageFile[]>;
  conversationId?: string;
  sharedChat?: SharedChatDocumentContext;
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
          createImageReferences(
            document.format === 'pptx' ? PPTX_IMAGE_SIZE : DEFAULT_IMAGE_SIZE,
            fileMapping,
            messageFileMapping,
          ),
          {
            title: document.title,
            pdfDocument:
              sharedChat === undefined
                ? conversationId === undefined
                  ? undefined
                  : { conversationId, toolCallId }
                : { ...sharedChat, toolCallId },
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
