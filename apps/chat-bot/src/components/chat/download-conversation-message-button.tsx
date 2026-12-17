'use client';

import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { useTranslations } from 'next-intl';
import React from 'react';

import { useToast } from '@/components/common/toast';
import Spinner from '@/components/icons/spinner';
import type { ChatMessage } from '@/types/chat';
import { createConversationDocxBlob } from '@/utils/document-generation';
import { downloadFileFromBlob } from '@/utils/files/blob-download';

import { ConversationImagesContext } from './chat-image';
import { useChatImageLabels } from './chat-image-labels';
import { useConversationDownload } from './conversation-download-context';

export default function DownloadConversationMessageButton({
  message,
  characterName = 'AIS.chat',
}: {
  message: ChatMessage;
  characterName?: string;
}) {
  const { data } = useConversationDownload();
  const { hiddenBadgeFileIds } = useChatImageLabels();
  const images = React.useContext(ConversationImagesContext);
  const [isLoading, setIsLoading] = React.useState(false);
  const toast = useToast();
  const tCommon = useTranslations('common');

  async function handleDownload() {
    try {
      setIsLoading(true);

      if (!message.createdAt) {
        throw new Error('Cannot export a message without a creation timestamp');
      }
      const createdAt = message.createdAt.toISOString();
      const blob = await createConversationDocxBlob({
        messages: [message],
        images,
        hiddenBadgeFileIds,
        createdAt,
        modelName: message.modelName ?? 'AIS.chat',
      });
      const title = data?.conversationTitle ?? 'Konversation';
      downloadFileFromBlob(
        blob,
        `${createdAt.slice(0, 10)} ${characterName} Antwort aus ${title}.docx`,
      );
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
