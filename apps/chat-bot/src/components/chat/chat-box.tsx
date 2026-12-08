import { FileModel } from '@shared/db/schema';
import { WebSource } from '@shared/db/types';
import { utils } from '@shared/utils';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { type ChatStatus, type UIMessage } from '@/types/chat';
import { TOOL_NAMES } from '@/types/tool-names';
import {
  getGeneratedImageFileIds,
  replaceGeneratedImageMarkdown,
} from '@/utils/chat/generated-image';
import { replacePlotBlocks } from '@/utils/code-blocks';
import { copyChatReplyImageOnly, getChatReplyHtml } from '@/utils/files/chat-clipboard';
import type { SharedChatDocumentContext } from '@/utils/files/generated-document';
import { isImageFile } from '@/utils/files/generic';
import { cn } from '@/utils/tailwind';

import useBreakpoints from '../hooks/use-breakpoints';
import { AiActivityPanel } from './activity/ai-activity';
import DisplayFileAttachment from './display-file-attachment';
import { GeneratedDocumentAttachment } from './document/generated-document-attachment';
import MarkdownDisplay from './markdown-display';
import { MessageActions } from './message-actions';
import MessageImageAttachment, { type MessageFileModel } from './message-image-attachment';
import { PlotStreamingContext } from './plot/plot-block';
import Citation from './sources/citation';
import AudioPlayer from './speech/audio-player';
import { GenerateSpeechStreamFn } from './speech/types';

// Re-export for consumers
export type { MessageFileModel };

// Chromium lets a triple-click selection of the last paragraph leak into the following nodes, e.g.
// the AI activity toggle after a user message or the action buttons below an assistant message.
// The line break stops the selection at the end of the paragraph.
function SelectionBarrier() {
  return (
    <div aria-hidden="true" className="-mt-2 h-0 overflow-hidden opacity-0">
      <br />
    </div>
  );
}

export function ChatBox({
  assistantIcon,
  message,
  fileMapping,
  messageFileMapping: messageFileMapping,
  index,
  webSources,
  isLastNonUser,
  isLoading,
  regenerateMessage,
  canRegenerateMessage,
  conversationId,
  characterName,
  status,
  showActivityDialog,
  generateSpeechStreamFn,
  speechVoice,
  isSpeechModelEnabled,
  speechOnly,
  sharedChat,
}: {
  assistantIcon?: ReactNode;
  message: UIMessage;
  fileMapping?: Map<string, FileModel[]>;
  messageFileMapping?: Map<string, MessageFileModel[]>;
  index: number;
  webSources?: WebSource[];
  isLastNonUser: boolean;
  isLoading: boolean;
  regenerateMessage: () => void;
  canRegenerateMessage: boolean;
  conversationId?: string;
  characterName?: string;
  status: ChatStatus;
  showActivityDialog?: boolean;
  generateSpeechStreamFn: GenerateSpeechStreamFn;
  speechVoice?: string;
  isSpeechModelEnabled: boolean;
  speechOnly: boolean;
  sharedChat?: SharedChatDocumentContext;
}) {
  const { isAtLeast } = useBreakpoints();
  const tCommon = useTranslations('common');
  const [isTextVisible, setIsTextVisible] = useState(false);
  const markdownRef = useRef<HTMLDivElement>(null);

  const userClassName =
    message.role === 'user'
      ? 'w-fit p-4 rounded-2xl rounded-br-none self-end bg-secondary/30 max-w-[70%] wrap-break-word'
      : 'w-full min-w-0';

  // Check both persisted files and message-associated files for this message
  const dbFiles = fileMapping?.get(message.id);
  const messageFiles = messageFileMapping?.get(message.id);
  // Prefer persisted files, overlaying an existing preview URL when available.
  // Fall back to message-associated files when no persisted entry exists.
  const allFiles = useMemo(
    () =>
      dbFiles?.map((file) => {
        const localUrl = messageFiles?.find((messageFile) => messageFile.id === file.id)?.localUrl;
        return localUrl === undefined ? file : { ...file, localUrl };
      }) ?? messageFiles,
    [dbFiles, messageFiles],
  );
  const hasFiles = allFiles !== undefined && allFiles.length > 0;
  const generatedImageFileIds = useMemo(() => {
    const fileIds =
      message.role === 'assistant'
        ? getGeneratedImageFileIds((allFiles ?? []).map((file) => file.id))
        : new Set<string>();
    if (message.role === 'assistant' && message.generatedImageFileId !== undefined) {
      fileIds.add(message.generatedImageFileId);
    }
    return fileIds;
  }, [allFiles, message.generatedImageFileId, message.role]);

  const parsedUrls =
    message.role === 'user' ? (utils.url.parseHyperlinks(message.content) ?? []) : [];
  const userWebSources = message.role === 'user' ? [...(webSources ?? [])] : [];
  const activitySteps = message.role === 'assistant' ? (message.activitySteps ?? []) : [];

  for (const url of parsedUrls) {
    if (userWebSources.find((source) => source.link === url) === undefined) {
      userWebSources.push({ link: url });
    }
  }

  // Separate image files from non-image files
  const imageFiles = allFiles?.filter((file) => isImageFile(file.name)) ?? [];
  const nonImageFiles = allFiles?.filter((file) => !isImageFile(file.name)) ?? [];

  const maybeFileAttachment =
    hasFiles && message.role === 'user' ? (
      <div className="flex w-full min-w-0 flex-col items-end gap-4 self-end pb-0 pt-0 mb-4">
        {/* Display images */}
        {imageFiles.length > 0 && (
          <div className="flex w-full min-w-0 flex-row flex-wrap justify-end gap-2">
            {imageFiles.map((file) => (
              // The authenticated scaled-image fallback only works for files owned by the current user (fileMapping).
              <MessageImageAttachment
                file={file}
                key={file.id}
                allowFallbackUrl={fileMapping !== undefined}
                className="max-w-[min(20rem,100%)]"
              />
            ))}
          </div>
        )}
        {/* Display non-image files */}
        {nonImageFiles.length > 0 && (
          <div className="flex w-fit max-w-full min-w-0 flex-row flex-wrap justify-end gap-2 overflow-hidden">
            {nonImageFiles.map((file) => (
              <DisplayFileAttachment fileName={file.name} key={file.id} />
            ))}
          </div>
        )}
      </div>
    ) : null;

  const maybeUserWebSources =
    userWebSources.length > 0 && (!isLoading || !isLastNonUser) ? (
      <div
        className="relative flex flex-wrap text-ellipsis gap-2 self-end mt-1 mb-2 w-[70%]"
        dir="rtl"
      >
        {userWebSources.map((webSource, sourceIndex) => {
          return (
            <Citation
              className="p-0"
              key={`user-link-${index}-${sourceIndex}`}
              webSource={webSource}
            />
          );
        })}
      </div>
    ) : null;

  // Turn number within the conversation (1-based), shared by a user message and its assistant reply.
  const assistantMessageNumber = Math.floor(index / 2 + 1);

  const AiActivity =
    activitySteps.length > 0 && !showActivityDialog ? (
      <AiActivityPanel steps={activitySteps} messageIndex={assistantMessageNumber} />
    ) : null;

  const margin =
    allFiles !== undefined || userWebSources.length > 0 || AiActivity !== null ? 'm-0 mt-4' : 'm-4';

  // Keep image markup out of the clipboard's plain-text representation.
  const plainText = useMemo(() => {
    const replacePlots = (content: string) =>
      replacePlotBlocks(content, (title) =>
        title ? tCommon('plot.description', { title }) : tCommon('plot.label'),
      );
    return replacePlots(
      replaceGeneratedImageMarkdown(message.content, generatedImageFileIds, () => ''),
    );
  }, [message.content, generatedImageFileIds, tCommon]);
  const speechText = useMemo(() => {
    if (message.role !== 'assistant' || generatedImageFileIds.size === 0) {
      return plainText;
    }
    const replacePlots = (content: string) =>
      replacePlotBlocks(content, (title) =>
        title ? tCommon('plot.description', { title }) : tCommon('plot.label'),
      );
    const withImageAlt = replaceGeneratedImageMarkdown(
      message.content,
      generatedImageFileIds,
      (alt) => alt,
    );
    return replacePlots(withImageAlt);
  }, [message.content, generatedImageFileIds, message.role, plainText, tCommon]);

  const isAssistantSpeechOnly = message.role === 'assistant' && speechOnly;
  const isInitialMessage = message.id === 'initial-message';
  const actionsVisible = message.role === 'assistant' && (!isLastNonUser || status !== 'streaming');

  // The player is shown immediately in speech-only mode; otherwise it stays hidden until the user
  // reveals it via `ShowAudioPlayerButton`.
  const [showAudioPlayer, setShowAudioPlayer] = useState(isAssistantSpeechOnly);

  // Starts playback automatically once the current (last) assistant message has just finished
  // streaming. Uses a counter bumped exactly once per streaming-to-ready transition, so historical
  // messages that are already complete when the page loads never auto-play. Aborted streams end in
  // 'error' and must not be read aloud.
  const [autoPlayTrigger, setAutoPlayTrigger] = useState(0);
  const previousStatusRef = useRef(status);
  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    previousStatusRef.current = status;
    if (
      isAssistantSpeechOnly &&
      isLastNonUser &&
      previousStatus === 'streaming' &&
      status === 'ready'
    ) {
      setAutoPlayTrigger((trigger) => trigger + 1);
    }
  }, [status, isAssistantSpeechOnly, isLastNonUser]);

  const maybeShowMessageIcons = actionsVisible ? (
    <MessageActions
      message={message}
      plainText={plainText}
      getHtml={async () => {
        const content = markdownRef.current;
        if (!content) {
          return undefined;
        }

        return getChatReplyHtml(content);
      }}
      copyContent={
        generatedImageFileIds.size > 0 && plainText.trim().length === 0
          ? () => {
              const content = markdownRef.current;
              if (!content) {
                throw new Error('No rendered generated image to copy');
              }
              return copyChatReplyImageOnly(content);
            }
          : undefined
      }
      copyDisabled={plainText.trim().length === 0 && isAssistantSpeechOnly && !isTextVisible}
      status={status}
      conversationId={conversationId}
      characterName={characterName}
      files={allFiles ?? []}
      regenerateMessage={regenerateMessage}
      canRegenerateMessage={canRegenerateMessage}
      isSpeechModelEnabled={isSpeechModelEnabled}
      showActivityDialog={showActivityDialog}
      activitySteps={activitySteps}
      isLastMessage={isLastNonUser}
      speechOnly={isAssistantSpeechOnly}
      isInitialMessage={isInitialMessage}
      isTextVisible={isTextVisible}
      onToggleText={() => setIsTextVisible((visible) => !visible)}
      showAudioPlayer={showAudioPlayer}
      onToggleAudioPlayer={() => setShowAudioPlayer((visible) => !visible)}
    />
  ) : null;

  const maybeAudioPlayer =
    message.role === 'assistant' ? (
      <AudioPlayer
        key={speechVoice ?? ''}
        isSpeechModelEnabled={isSpeechModelEnabled}
        text={speechText}
        isInitialMessage={isInitialMessage}
        isGenerating={isLastNonUser && status === 'streaming'}
        generateSpeechStreamFn={generateSpeechStreamFn}
        hidden={!showAudioPlayer}
        autoPlayTrigger={autoPlayTrigger}
        className="w-full"
      />
    ) : null;

  const showMessageText = !isAssistantSpeechOnly || isTextVisible;

  const messageContent = (
    <PlotStreamingContext.Provider value={status === 'streaming' && isLastNonUser}>
      <MarkdownDisplay
        contentRef={markdownRef}
        generatedImageFileIds={message.role === 'assistant' ? generatedImageFileIds : undefined}
      >
        {message.content}
      </MarkdownDisplay>
      <SelectionBarrier />
    </PlotStreamingContext.Provider>
  );

  const generatedDocuments = activitySteps.flatMap((step) =>
    step.kind === 'tool' &&
    step.tool === TOOL_NAMES.generateDocument &&
    step.failed !== true &&
    step.document !== undefined &&
    step.detail !== undefined
      ? [{ id: step.id, document: step.document, fileName: step.detail }]
      : [],
  );
  const isStreamingThisMessage = isLastNonUser && status === 'streaming';
  const maybeGeneratedDocuments =
    generatedDocuments.length > 0 && !isStreamingThisMessage ? (
      <div className="flex w-full min-w-0 flex-row flex-wrap gap-2">
        {generatedDocuments.map(({ id, document, fileName }) => (
          <GeneratedDocumentAttachment
            key={id}
            toolCallId={id}
            document={document}
            fileName={fileName}
            fileMapping={fileMapping}
            messageFileMapping={messageFileMapping}
            sharedChat={sharedChat}
          />
        ))}
      </div>
    ) : null;

  return (
    <>
      {AiActivity}
      {/* Hover surface for the message actions revealed by MessageActions. */}
      <div key={index} className={cn('w-full group/message', userClassName, margin)}>
        <div aria-label={`${message.role} message ${assistantMessageNumber}`}>
          <div className={cn('flex min-w-0', isAtLeast.sm ? 'flex-row' : 'flex-col')}>
            {message.role === 'assistant' && assistantIcon}
            <div
              className={cn(
                'flex flex-col items-start gap-2',
                message.role === 'assistant' && 'w-full min-w-0',
              )}
            >
              {showMessageText && messageContent}
              {maybeGeneratedDocuments}
              {maybeAudioPlayer}
              {maybeShowMessageIcons}
            </div>
          </div>
        </div>
      </div>
      {maybeUserWebSources}
      {maybeFileAttachment}
    </>
  );
}
