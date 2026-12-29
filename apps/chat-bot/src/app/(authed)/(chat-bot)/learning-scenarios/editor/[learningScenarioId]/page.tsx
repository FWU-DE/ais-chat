import { getCommunityTemplateRequestWithEvents } from '@shared/community-templates/community-template-service';
import { WebSource } from '@shared/db/types';
import { getLearningScenarioForEditView } from '@shared/learning-scenarios/learning-scenario-service';
import { getSpeechModelVoices } from '@shared/llm-models/llm-model-service';
import { getOfficialSharingEditorData } from '@shared/official-templates/official-template-service';
import { type Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { isWebSearchAvailable } from '@/app/api/chat/websearch';
import { requireAuth } from '@/auth/requireAuth';
import { DefaultPageLayout } from '@/components/layout/default-page-layout';
import { handleErrorInServerComponent } from '@/error/handle-error-in-server-component';

import { LearningScenarioEdit } from './learning-scenario-edit';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('learning-scenarios.page-titles');
  return {
    title: t('edit'),
  };
}

export default async function Page(
  props: PageProps<'/learning-scenarios/editor/[learningScenarioId]'>,
) {
  const { learningScenarioId } = await props.params;
  const { user, federalState } = await requireAuth();

  const {
    learningScenario,
    relatedFiles,
    avatarPictureUrl,
    maxBudget,
    usedBudget,
    budgetUsedBySharedChat,
    isFavorite: initialIsFavorite,
  } = await getLearningScenarioForEditView({
    learningScenarioId,
    user,
    federalState,
  }).catch(handleErrorInServerComponent);

  const readOnly = user.id !== learningScenario.userId;

  if (readOnly) {
    redirect(`/learning-scenarios/${learningScenarioId}`);
  }

  const communityTemplateRequest = await getCommunityTemplateRequestWithEvents({
    entityRef: { entityType: 'learningScenario', entityId: learningScenarioId },
    user,
  }).catch(handleErrorInServerComponent);

  const officialSharing = await getOfficialSharingEditorData({
    entityRef: { entityType: 'learningScenario', entityId: learningScenarioId },
    user,
  }).catch(handleErrorInServerComponent);

  const initialLinks = learningScenario.attachedLinks
    .filter((l) => l && l !== '')
    .map(
      (url) =>
        ({
          link: url,
          error: false,
        }) as WebSource,
    );

  const isSpeechAvailable = federalState.featureToggles.isSpeechModelEnabled === true;
  const speechVoices = isSpeechAvailable ? await getSpeechModelVoices() : [];
  const isImageGenerationAvailable = federalState.featureToggles.isImageGenerationEnabled === true;

  return (
    <DefaultPageLayout layoutConfig={{ layout: 'form' }}>
      <LearningScenarioEdit
        learningScenario={learningScenario}
        relatedFiles={relatedFiles}
        initialLinks={initialLinks}
        avatarPictureUrl={avatarPictureUrl}
        initialIsFavorite={initialIsFavorite}
        initialCommunityTemplateRequest={communityTemplateRequest}
        usedBudget={usedBudget ?? 0}
        maxBudget={maxBudget ?? 500}
        budgetUsedBySharedChat={budgetUsedBySharedChat}
        isWebSearchAvailable={isWebSearchAvailable()}
        isSpeechAvailable={isSpeechAvailable}
        isImageGenerationAvailable={isImageGenerationAvailable}
        speechVoices={speechVoices}
        officialSharing={officialSharing}
      />
    </DefaultPageLayout>
  );
}
