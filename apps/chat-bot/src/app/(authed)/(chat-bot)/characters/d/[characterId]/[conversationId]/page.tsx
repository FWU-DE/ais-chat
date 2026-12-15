import { getCharacterForExistingConversation } from '@shared/characters/character-service';
import {
  getConversation,
  getConversationMessages,
} from '@shared/conversation/conversation-service';
import { dbGetLlmModelsByFederalStateId } from '@shared/db/functions/llm-model';
import { NotFoundError } from '@shared/error';
import { getAvatarPictureUrl } from '@shared/files/fileService';
import { getDefaultModelNameByFederalStateId } from '@shared/llm-models/llm-model-service';
import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { z } from 'zod';

import { requireAuth } from '@/auth/requireAuth';
import Chat from '@/components/chat/chat';
import { toChatCharacterDto } from '@/components/chat/chat-client-dto';
import Logo from '@/components/common/logo';
import { isAiSimulated } from '@/components/custom-chat/ai-label/ai-label';
import { DefaultPageLayout } from '@/components/layout/default-page-layout';
import { LlmModelsProvider } from '@/components/providers/llm-model-provider';
import { handleErrorInServerComponent } from '@/error/handle-error-in-server-component';
import type { ChatMessage as Message } from '@/types/chat';
import { convertMessageModelToDisplayMessages } from '@/utils/chat/messages';
import { parseSearchParams } from '@/utils/parse-search-params';

export const dynamic = 'force-dynamic';
const searchParamsSchema = z.object({ model: z.string().optional() });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('characters.page-titles');
  return {
    title: t('chat'),
  };
}

export default async function Page(
  props: PageProps<'/characters/d/[characterId]/[conversationId]'>,
) {
  const params = await props.params;
  const searchParams = parseSearchParams(searchParamsSchema, await props.searchParams);
  const { user, federalState } = await requireAuth();
  const userAndContext = {
    ...user,
    federalState,
  };

  const [chat, rawChatMessages, character] = await Promise.all([
    getConversation({
      conversationId: params.conversationId,
      userId: user.id,
    }),
    getConversationMessages({
      conversationId: params.conversationId,
      userId: user.id,
    }),
    getCharacterForExistingConversation({
      characterId: params.characterId,
      conversationId: params.conversationId,
      user,
    }),
  ]).catch(handleErrorInServerComponent);

  if (chat.characterId !== params.characterId) {
    handleErrorInServerComponent(new NotFoundError('Conversation not found'));
  }

  const dbMessages = convertMessageModelToDisplayMessages(rawChatMessages);

  // Prepend the character's initial message since it is not persisted in DB
  const chatMessages: Message[] = character.initialMessage
    ? [
        { id: 'initial-message', role: 'assistant', content: character.initialMessage },
        ...dbMessages,
      ]
    : dbMessages;

  const models = await dbGetLlmModelsByFederalStateId({
    federalStateId: federalState.id,
  });

  const lastUsedModelInChat = rawChatMessages.at(-1)?.modelName;
  const defaultModelName = await getDefaultModelNameByFederalStateId(federalState.id, models);

  const currentModel =
    searchParams.model ?? lastUsedModelInChat ?? user.lastUsedModel ?? defaultModelName;

  const avatarPictureUrl = await getAvatarPictureUrl(character.pictureId);
  const logoElement = <Logo logoPath={userAndContext.federalState.pictureUrls?.logo} />;
  return (
    <LlmModelsProvider
      models={models}
      initialModelName={currentModel}
      defaultModelName={defaultModelName}
      initialDownloadConversationEnabled={rawChatMessages.length > 0}
    >
      <DefaultPageLayout
        layoutConfig={{
          layout: 'chat',
          headerConfig: {
            chatId: chat.id,
            title: character.name,
            isAiSimulated: isAiSimulated(character.filterGroup?.categories),
            downloadConversationEnabled: rawChatMessages.length > 0,
          },
        }}
      >
        <Chat
          id={chat.id}
          initialMessages={chatMessages}
          character={toChatCharacterDto(character)}
          enableFileUpload={true}
          imageSource={avatarPictureUrl}
          logoElement={logoElement}
        />
      </DefaultPageLayout>
    </LlmModelsProvider>
  );
}
