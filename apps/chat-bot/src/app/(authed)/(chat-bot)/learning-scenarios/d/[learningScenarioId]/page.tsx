import { dbGetLlmModelsByFederalStateId } from '@shared/db/functions/llm-model';
import { getAvatarPictureUrl } from '@shared/files/fileService';
import { getLearningScenarioForChatSession } from '@shared/learning-scenarios/learning-scenario-service';
import { getDefaultModelNameByFederalStateId } from '@shared/llm-models/llm-model-service';
import { generateUUID } from '@shared/utils/uuid';
import { type Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { z } from 'zod';

import { requireAuth } from '@/auth/requireAuth';
import Chat from '@/components/chat/chat';
import { toChatLearningScenarioDto } from '@/components/chat/chat-client-dto';
import Logo from '@/components/common/logo';
import { isAiSimulated } from '@/components/custom-chat/ai-label/ai-label';
import { DefaultPageLayout } from '@/components/layout/default-page-layout';
import { LlmModelsProvider } from '@/components/providers/llm-model-provider';
import { parseSearchParams } from '@/utils/parse-search-params';

export const dynamic = 'force-dynamic';
const searchParamsSchema = z.object({ model: z.string().optional() });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('learning-scenarios.page-titles');
  return {
    title: t('chat'),
  };
}

export default async function Page(props: PageProps<'/learning-scenarios/d/[learningScenarioId]'>) {
  const { learningScenarioId } = await props.params;
  const searchParams = parseSearchParams(searchParamsSchema, await props.searchParams);

  const id = generateUUID();
  const { user, federalState } = await requireAuth();
  const userAndContext = {
    ...user,
    federalState,
  };

  const learningScenario = await getLearningScenarioForChatSession({
    learningScenarioId,
    user,
  }).catch(() => {
    notFound();
  });

  const models = await dbGetLlmModelsByFederalStateId({
    federalStateId: federalState.id,
  });
  const learningScenarioModel = models.find((m) => m.id === learningScenario.modelId)?.name;
  const defaultModelName = await getDefaultModelNameByFederalStateId(federalState.id, models);

  const currentModel =
    searchParams.model ?? learningScenarioModel ?? user.lastUsedModel ?? defaultModelName;

  const avatarPictureUrl = await getAvatarPictureUrl(learningScenario.pictureId);
  const logoElement = <Logo logoPath={userAndContext.federalState.pictureUrls?.logo} />;

  return (
    <LlmModelsProvider
      models={models}
      initialModelName={currentModel}
      defaultModelName={defaultModelName}
    >
      <DefaultPageLayout
        layoutConfig={{
          layout: 'chat',
          headerConfig: {
            chatId: id,
            title: learningScenario.name,
            isAiSimulated: isAiSimulated(learningScenario.filterGroup?.categories),
            downloadConversationEnabled: false,
          },
        }}
      >
        <Chat
          id={id}
          initialMessages={[]}
          learningScenario={toChatLearningScenarioDto(learningScenario)}
          imageSource={avatarPictureUrl}
          enableFileUpload={true}
          logoElement={logoElement}
        />
      </DefaultPageLayout>
    </LlmModelsProvider>
  );
}
