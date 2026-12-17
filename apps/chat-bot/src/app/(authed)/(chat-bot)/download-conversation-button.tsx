'use client';

import { BoxArrowDownIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { useTranslations } from 'next-intl';

import type { ConversationDownloadData } from '@/components/chat/conversation-download-context';
import Spinner from '@/components/icons/spinner';
import { createConversationDocxBlob } from '@/utils/document-generation';

type DownloadConversationButtonProps = {
  onDownload: () => void;
  isLoading: boolean;
  disabled: boolean;
};

type DownloadConversationParams = ConversationDownloadData & {
  hiddenBadgeFileIds: ReadonlySet<string>;
  characterName?: string;
};

export async function fetchConversationDownload({
  messages,
  fileMapping,
  createdAt,
  conversationTitle,
  characterName,
  hiddenBadgeFileIds,
}: DownloadConversationParams) {
  const createdAtISOString = createdAt.toISOString();
  const gptName = characterName ?? 'AIS.chat';
  const conversationName = conversationTitle ?? 'Konversation';
  const modelName = messages.findLast(
    (message) => message.role === 'assistant' && message.modelName !== undefined,
  )?.modelName;
  return {
    blob: await createConversationDocxBlob({
      messages,
      fileMapping,
      hiddenBadgeFileIds,
      createdAt: createdAtISOString,
      modelName: modelName ?? 'AIS.chat',
      conversationTitle,
    }),
    fileName: `${createdAtISOString.slice(0, 10)} ${gptName} Gespräch über ${conversationName}.docx`,
  };
}

export default function DownloadConversationButton({
  onDownload,
  isLoading,
  disabled,
}: DownloadConversationButtonProps) {
  const t = useTranslations('common');

  return (
    <Button
      variant="ghost"
      size="icon-round"
      className="text-primary"
      title={t('conversation-download')}
      onClick={onDownload}
      disabled={disabled}
    >
      {isLoading ? (
        <Spinner className="p-2 size-8" />
      ) : (
        <BoxArrowDownIcon className="size-6 text-primary" />
      )}
    </Button>
  );
}
