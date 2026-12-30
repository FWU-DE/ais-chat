'use client';

import { BoxArrowDownIcon, TrashSimpleIcon } from '@phosphor-icons/react';
import { ConfirmAlertDialog, useConfirmAlertDialog } from '@ui/components/alert-dialog';
import { Button } from '@ui/components/button';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import React from 'react';

import DownloadSharedConversationButton, {
  fetchSharedConversationDownload,
} from '@/app/(unauth)/ua/download-shared-conversation-button';
import { useToast } from '@/components/common/toast';
import { type ChatMessage as Message } from '@/types/chat';
import type { ConversationExportExercise } from '@/utils/document-generation/conversation-export/conversation-export';
import { downloadFileFromBlob } from '@/utils/files/blob-download';
import { cn } from '@/utils/tailwind';
import { reductionBreakpoint } from '@/utils/tailwind/layout';

import { AiTextLabel } from '../custom-chat/ai-label/ai-text-label';
import useBreakpoints from '../hooks/use-breakpoints';
import ProfileMenu from '../navigation/profile-menu';
import {
  ThreeDotsProfileMenu,
  type ThreeDotsProfileMenuItem,
} from '../navigation/three-dots-profile-menu';
import { useChatImageLabels } from './chat-image-labels';
import type { ConversationDownloadFile } from './conversation-download-context';

export function SharedChatHeader({
  chatActive,
  disableNewChat,
  hasMessages,
  t,
  handleOpenNewChat,
  title,
  messages,
  imageSource,
  isAiSimulated,
  dialogStarted,
  fileMapping,
  imageUrl,
  exercise,
}: {
  chatActive: boolean;
  disableNewChat: boolean;
  hasMessages: boolean;
  t: ReturnType<typeof useTranslations>;
  handleOpenNewChat: () => void;
  title: string;
  messages: Message[];
  imageSource?: string;
  isAiSimulated: boolean;
  dialogStarted: boolean;
  fileMapping: ReadonlyMap<string, ConversationDownloadFile[]>;
  imageUrl: (file: ConversationDownloadFile) => string;
  exercise?: ConversationExportExercise;
}) {
  const { isBelow } = useBreakpoints();
  const { hiddenBadgeFileIds } = useChatImageLabels();
  const tCommon = useTranslations('common');
  const { dialogProps: deleteDialogProps, confirm: confirmDelete } = useConfirmAlertDialog();
  const toast = useToast();

  const showCompactHeader = isBelow[reductionBreakpoint];

  const openDeleteConfirm = React.useCallback(() => {
    confirmDelete(handleOpenNewChat);
  }, [confirmDelete, handleOpenNewChat]);

  const customMenuItems: ThreeDotsProfileMenuItem[] = [
    {
      id: 'delete-chat',
      label: tCommon('delete'),
      icon: <TrashSimpleIcon className="size-5 text-primary" />,
      disabled: disableNewChat,
      onSelect: openDeleteConfirm,
    },
    {
      id: 'download-chat',
      label: tCommon('conversation-download'),
      icon: <BoxArrowDownIcon className="size-5 text-primary" />,
      disabled: !chatActive || !hasMessages,
      onSelect: async () => {
        if (!chatActive || !hasMessages) {
          return;
        }

        try {
          const { blob, fileName } = await fetchSharedConversationDownload({
            conversationMessages: messages,
            sharedConversationName: title,
            exercise,
            fileMapping,
            imageUrl,
            hiddenBadgeFileIds,
          });

          downloadFileFromBlob(blob, fileName);
        } catch {
          toast.error('Der Download der Konversation ist fehlgeschlagen.');
        }
      },
    },
  ];

  return (
    <header
      className={cn(
        'flex gap-4 justify-between items-center py-[1.15rem] px-2',
        isBelow[reductionBreakpoint] && 'justify-start',
      )}
    >
      {!showCompactHeader && (
        <Button
          variant="ghost"
          size="icon-round"
          className="text-primary"
          disabled={disableNewChat}
          onClick={openDeleteConfirm}
          data-testid="custom-chat-delete-button"
        >
          <TrashSimpleIcon className="size-5 text-primary" />
        </Button>
      )}
      <div className="grow"></div>
      <span className="flex justify-start text-xl text-ellipsis truncate items-center gap-2">
        {dialogStarted && imageSource && (
          <Image
            src={imageSource ?? ''}
            alt={tCommon('profile-picture')}
            width={30}
            height={30}
            className="rounded-enterprise-sm"
            unoptimized
          />
        )}
        {dialogStarted && (
          <span className="flex min-w-0 flex-col items-center">
            <span className="w-full truncate">{title}</span>
            {isAiSimulated && <AiTextLabel />}
          </span>
        )}
      </span>
      <div className="grow"></div>

      {!showCompactHeader ? (
        <>
          <DownloadSharedConversationButton
            conversationMessages={messages}
            disabled={!chatActive || !hasMessages}
            sharedConversationName={title}
            exercise={exercise}
            showText={false}
            fileMapping={fileMapping}
            imageUrl={imageUrl}
          />
          <ProfileMenu userAndContext={undefined} />
        </>
      ) : (
        <ThreeDotsProfileMenu customItems={customMenuItems} />
      )}
      <ConfirmAlertDialog
        title={t('delete-chat-modal-title')}
        description={t('delete-chat-modal-description')}
        confirmLabel={t('delete-chat-modal-confirm-button')}
        cancelLabel={tCommon('cancel')}
        {...deleteDialogProps}
      />
    </header>
  );
}
