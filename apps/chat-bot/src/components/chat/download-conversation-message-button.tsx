'use client';

import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { useTranslations } from 'next-intl';
import React from 'react';

import { useToast } from '@/components/common/toast';
import Spinner from '@/components/icons/spinner';
import type { ChatMessage } from '@/types/chat';
import {
  createConversationExportMessages,
  defaultConversationImageUrl,
  formatConversationExport,
} from '@/utils/document-generation/conversation-export/conversation-export';
import { downloadFileFromBlob } from '@/utils/files/blob-download';
import { createGeneratedImageReferences } from '@/utils/files/generated-image-references';

import type { ConversationDownloadFile } from './conversation-download-context';
import { useConversationDownload } from './conversation-download-context';

type DownloadConversationMessageButtonProps = {
  message: ChatMessage;
  files: ConversationDownloadFile[];
  characterName?: string;
};

type DownloadConversationMessageParams = {
  message: DownloadConversationMessageButtonProps['message'];
  files: ConversationDownloadFile[];
  characterName?: string;
  modelName?: string;
  conversationTitle?: string;
};

export async function fetchConversationMessageDownload({
  message,
  files,
  characterName,
  modelName,
  conversationTitle,
}: DownloadConversationMessageParams) {
  if (message.createdAt === undefined) {
    throw new Error('Cannot export a message without a creation timestamp');
  }
  const createdAt = message.createdAt.toISOString();
  const fileMapping = new Map([[message.id, files]]);
  const exportMessages = createConversationExportMessages({ messages: [message], fileMapping });
  const imageReferences = await createGeneratedImageReferences({
    messages: [message],
    fileMapping,
    imageUrl: defaultConversationImageUrl,
  });
  const gptName = characterName ?? 'AIS.chat';
  const conversationName = conversationTitle ?? 'Konversation';
  const { markdownToDocxBlob } = await import('@/utils/document-generation/docx/docx-builder');
  return {
    blob: await markdownToDocxBlob(
      formatConversationExport({
        messages: exportMessages,
        createdAt,
        modelName: modelName ?? 'AIS.chat',
      }),
      { imageReferences },
    ),
    fileName: `${createdAt.slice(0, 10)} ${gptName} Antwort aus ${conversationName}.docx`,
  };
}

export default function DownloadConversationMessageButton({
  message,
  files,
  characterName,
}: DownloadConversationMessageButtonProps) {
  const { data: conversationDownloadData } = useConversationDownload();
  const [isLoading, setIsLoading] = React.useState(false);
  const toast = useToast();
  const tCommon = useTranslations('common');

  async function handleDownload() {
    try {
      setIsLoading(true);

      const { blob, fileName } = await fetchConversationMessageDownload({
        message,
        files,
        characterName,
        conversationTitle: conversationDownloadData?.conversationTitle,
        modelName: message.modelName,
      });

      downloadFileFromBlob(blob, fileName);
    } catch {
      toast.error(tCommon('message-download-error'));
    } finally {
      setIsLoading(false);
    }
  }

  const label = tCommon('message-download');

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={handleDownload}
      disabled={isLoading}
      aria-label={label}
      title={label}
      className="text-primary"
    >
      {isLoading ? (
        <Spinner className="p-1 size-5" />
      ) : (
        <DownloadSimpleIcon className="size-4 text-primary" />
      )}
    </Button>
  );
}
