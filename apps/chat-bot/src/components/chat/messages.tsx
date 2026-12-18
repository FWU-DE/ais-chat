import { FileModel } from '@shared/db/schema';
import { WebSource } from '@shared/db/types';

import type { AiActivityStep } from '@/types/ai-activity';
import { type ChatStatus, type UIMessage } from '@/types/chat';
import type { SharedChatDocumentContext } from '@/utils/document-generation';
import { getConversationImages } from '@/utils/images/conversation-images';
import { getSharedChatImageUrl } from '@/utils/shared-chat-files';

import { ChatBox, type MessageFileModel } from './chat-box';
import { ConversationImagesContext } from './chat-image';
import LoadingAnimation from './loading-animation';
import { AudioPlaybackCoordinatorProvider } from './speech/audio-playback-coordinator';
import { GenerateSpeechStreamFn } from './speech/types';

// Re-export for consumers that import from this file
export type { ChatStatus, MessageFileModel };

interface MessagesProps {
  messages: UIMessage[];
  isLoading: boolean;
  status: ChatStatus;
  reload: () => void;
  conversationId?: string;
  assistantIcon?: React.ReactNode;
  containerClassName: string;
  fileMapping?: Map<string, FileModel[]>;
  messageFileMapping?: Map<string, MessageFileModel[]>;
  webSourceMapping?: Map<string, WebSource[]>;
  activitySteps?: AiActivityStep[];
  showActivityDialog?: boolean;
  generateSpeechStreamFn: GenerateSpeechStreamFn;
  speechVoice?: string;
  isSpeechModelEnabled: boolean;
  speechOnly: boolean;
  sharedChat?: SharedChatDocumentContext;
}

export function Messages({
  messages,
  isLoading,
  status,
  reload,
  conversationId,
  assistantIcon,
  containerClassName,
  fileMapping,
  messageFileMapping: messageFileMapping,
  webSourceMapping,
  activitySteps = [],
  showActivityDialog = false,
  generateSpeechStreamFn,
  speechVoice,
  isSpeechModelEnabled,
  speechOnly,
  sharedChat,
}: MessagesProps): React.JSX.Element {
  const images = getConversationImages({
    messages,
    fileMapping,
    previews: messageFileMapping,
    imageUrl: fileMapping
      ? undefined
      : (fileId, previewUrl) =>
          previewUrl ?? (sharedChat && getSharedChatImageUrl({ ...sharedChat, fileId })),
  });
  const canRegenerateMessage = messages.some((message) => message.role === 'user');
  const lastMessage = messages[messages.length - 1];
  // Keep the loading animation visible until the assistant actually starts emitting text,
  // even once the message placeholder exists for early activity steps (status: 'streaming').
  const showLoadingAnimation =
    isLoading ||
    (status === 'streaming' && lastMessage?.role === 'assistant' && lastMessage.content === '');

  const messageList = (
    <div className={containerClassName}>
      <AudioPlaybackCoordinatorProvider>
        {messages.map((message, index) => (
          <ChatBox
            key={index}
            index={index}
            message={message}
            fileMapping={fileMapping}
            messageFileMapping={messageFileMapping}
            isLastNonUser={index === messages.length - 1 && message.role !== 'user'}
            isLoading={isLoading}
            regenerateMessage={reload}
            canRegenerateMessage={canRegenerateMessage}
            conversationId={conversationId}
            assistantIcon={assistantIcon}
            webSources={message.role === 'user' ? webSourceMapping?.get(message.id) : undefined}
            status={status}
            showActivityDialog={showActivityDialog}
            generateSpeechStreamFn={generateSpeechStreamFn}
            speechVoice={speechVoice}
            isSpeechModelEnabled={isSpeechModelEnabled}
            speechOnly={speechOnly}
            sharedChat={sharedChat}
          />
        ))}
      </AudioPlaybackCoordinatorProvider>
      {showLoadingAnimation && <LoadingAnimation activitySteps={activitySteps} />}
    </div>
  );
  return <ConversationImagesContext value={images}>{messageList}</ConversationImagesContext>;
}
