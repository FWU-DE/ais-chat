'use client';

import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@ui/components/alert-dialog';
import { Button } from '@ui/components/button';
import { useTranslations } from 'next-intl';

import DownloadSharedConversationButton from '@/app/(unauth)/ua/download-shared-conversation-button';
import type { ConversationDownloadFile } from '@/components/chat/conversation-download-context';
import StopWatchDoneIcon from '@/components/icons/stopwatch-done';
import { type ChatMessage as Message } from '@/types/chat';
import type { ConversationExportExercise } from '@/utils/document-generation/conversation-export/conversation-export';

type ExpiredChatModalProps = {
  conversationMessages: Message[];
  title: string;
  fileMapping: ReadonlyMap<string, ConversationDownloadFile[]>;
  imageUrl: (file: ConversationDownloadFile) => string;
  exercise?: ConversationExportExercise;
  handleRetry: () => void;
};

export default function ExpiredChatModal({
  conversationMessages,
  title,
  fileMapping,
  imageUrl,
  exercise,
  handleRetry,
}: ExpiredChatModalProps) {
  const t = useTranslations('sharing');
  const tCommon = useTranslations('common');
  const hasUserMessages = conversationMessages.some((message) => message.role === 'user');

  return (
    <AlertDialog open={true}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            <StopWatchDoneIcon className="text-dark-red" />
          </AlertDialogTitle>
          <AlertDialogDescription className="text-3xl w-full text-center">
            {t('expired-modal-description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="items-center sm:justify-center">
          {/* If the shared chat has expired, the messages are gone, so there is no way atm to download the conversation. */}
          <div className="flex flex-col items-center gap-4">
            {hasUserMessages && (
              <DownloadSharedConversationButton
                primaryButton
                characterName={title}
                exercise={exercise}
                conversationMessages={conversationMessages}
                disabled={false}
                fileMapping={fileMapping}
                imageUrl={imageUrl}
              />
            )}
            <Button onClick={handleRetry}>
              <ArrowClockwiseIcon className="size-5" />
              {tCommon('retry-button')}
            </Button>
          </div>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
