import { TextTIcon, TextTSlashIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { useTranslations } from 'next-intl';

import { type AiActivityStep } from '@/types/ai-activity';
import { type ChatStatus, type UIMessage } from '@/types/chat';
import { cn } from '@/utils/tailwind';

import CopyToClipboardButton from '../common/clipboard-button';
import ReloadIcon from '../icons/reload';
import { AiActivityDialog } from './activity/ai-activity';
import type { ConversationDownloadFile } from './conversation-download-context';
import DownloadConversationMessageButton from './download-conversation-message-button';
import ShowAudioPlayerButton from './speech/show-audio-player-button';

export function MessageActions({
  message,
  plainText,
  getHtml,
  status,
  conversationId,
  characterName,
  regenerateMessage,
  canRegenerateMessage,
  isSpeechModelEnabled,
  showActivityDialog,
  activitySteps,
  isLastMessage,
  speechOnly,
  isInitialMessage,
  isTextVisible,
  onToggleText,
  showAudioPlayer,
  onToggleAudioPlayer,
  files,
  copyContent,
  copyDisabled,
}: {
  message: UIMessage;
  plainText: string;
  getHtml: () => string | undefined | Promise<string | undefined>;
  copyContent?: () => Promise<void>;
  copyDisabled: boolean;
  status: ChatStatus;
  conversationId?: string;
  characterName?: string;
  files: ConversationDownloadFile[];
  regenerateMessage: () => void;
  canRegenerateMessage: boolean;
  isSpeechModelEnabled: boolean;
  showActivityDialog?: boolean;
  activitySteps: AiActivityStep[];
  isLastMessage: boolean;
  speechOnly: boolean;
  isInitialMessage: boolean;
  isTextVisible: boolean;
  onToggleText: () => void;
  showAudioPlayer: boolean;
  onToggleAudioPlayer: () => void;
}) {
  const tCommon = useTranslations('common');

  return (
    <div
      className={cn(
        'flex items-center gap-1 mt-1',
        // Older messages reveal their actions on hover/focus of the surrounding `group/message`,
        // but stay visible on touch devices, where there is no hover.
        !isLastMessage &&
          'transition-opacity pointer-fine:opacity-0 pointer-fine:pointer-events-none pointer-fine:group-hover/message:opacity-100 pointer-fine:group-hover/message:pointer-events-auto pointer-fine:focus-within:opacity-100 pointer-fine:focus-within:pointer-events-auto',
      )}
    >
      <CopyToClipboardButton
        text={plainText}
        getHtml={getHtml}
        copyContent={copyContent}
        size="icon-sm"
        title={tCommon('message-copy')}
        aria-label={tCommon('message-copy')}
        disabled={copyDisabled}
      />
      {conversationId !== undefined &&
        !isInitialMessage &&
        (!isLastMessage || status === 'ready') && (
          <DownloadConversationMessageButton
            message={message}
            files={files}
            characterName={characterName}
          />
        )}
      {isLastMessage && canRegenerateMessage && (
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          title={tCommon('regenerate-message-button')}
          onClick={() => regenerateMessage()}
          className="text-primary"
          data-testid="regenerate-message-button"
        >
          <ReloadIcon className="size-5 text-primary" />
        </Button>
      )}
      {speechOnly && (
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          onClick={onToggleText}
          title={isTextVisible ? tCommon('hide-message-text') : tCommon('show-message-text')}
          aria-label={isTextVisible ? tCommon('hide-message-text') : tCommon('show-message-text')}
          aria-pressed={isTextVisible}
          className="text-primary"
          data-testid="toggle-message-text-button"
        >
          {isTextVisible ? (
            <TextTSlashIcon className="size-4 text-primary" />
          ) : (
            <TextTIcon className="size-4 text-primary" />
          )}
        </Button>
      )}
      <ShowAudioPlayerButton
        isSpeechModelEnabled={isSpeechModelEnabled}
        showPlayer={showAudioPlayer}
        onToggle={onToggleAudioPlayer}
      />
      {showActivityDialog && <AiActivityDialog steps={activitySteps} />}
    </div>
  );
}
