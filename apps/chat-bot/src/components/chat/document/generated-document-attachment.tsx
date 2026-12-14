'use client';

import { logError } from '@shared/logging/logging';
import { useTranslations } from 'next-intl';
import { useContext, useState } from 'react';

import { useToast } from '@/components/common/toast';
import type { AiActivityDocument } from '@/types/ai-activity';
import { createGeneratedDocumentBlob, type DocumentSource } from '@/utils/document-generation';
import { createDocumentImageReferences } from '@/utils/document-generation/document-image-references';
import { downloadFileFromBlob } from '@/utils/files/blob-download';

import { ConversationImagesContext } from '../chat-image';
import DisplayFileAttachment from '../display-file-attachment';

export function GeneratedDocumentAttachment({
  toolCallId,
  document,
  fileName,
  documentSource,
}: {
  toolCallId: string;
  document: AiActivityDocument;
  fileName: string;
  documentSource: DocumentSource;
}) {
  const tCommon = useTranslations('common');
  const tFiles = useTranslations('file-interaction');
  const toast = useToast();
  const images = useContext(ConversationImagesContext);
  const [isDownloading, setIsDownloading] = useState(false);

  async function handleDownload() {
    setIsDownloading(true);
    try {
      downloadFileFromBlob(
        await createGeneratedDocumentBlob(
          document.content,
          document.format,
          createDocumentImageReferences(images, document.format),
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
