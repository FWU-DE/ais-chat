import { getCharacterForEditView } from '@shared/characters/character-service';
import { getCommunityTemplateRequestWithEvents } from '@shared/community-templates/community-template-service';
import { WebSource } from '@shared/db/types';
import { getSpeechModelVoices } from '@shared/llm-models/llm-model-service';
import { getOfficialSharingEditorData } from '@shared/official-templates/official-template-service';
import { type Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { isWebSearchAvailable } from '@/app/api/chat/websearch';
import { requireAuth } from '@/auth/requireAuth';
import { DefaultPageLayout } from '@/components/layout/default-page-layout';
import { handleErrorInServerComponent } from '@/error/handle-error-in-server-component';

import { CharacterEdit } from './character-edit';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('characters.page-titles');
  return {
    title: t('edit'),
  };
}

export default async function Page(props: PageProps<'/characters/editor/[characterId]'>) {
  const { characterId } = await props.params;
  const { user, federalState } = await requireAuth();

  const {
    character,
    relatedFiles,
    maybeSignedPictureUrl,
    maxBudget,
    usedBudget,
    budgetUsedBySharedChat,
    isFavorite: initialIsFavorite,
  } = await getCharacterForEditView({ characterId, user, federalState }).catch(
    handleErrorInServerComponent,
  );

  const readOnly = user.id !== character.userId;

  if (readOnly) {
    redirect(`/characters/${characterId}`);
  }

  const communityTemplateRequest = await getCommunityTemplateRequestWithEvents({
    entityRef: { entityType: 'character', entityId: characterId },
    user,
  }).catch(handleErrorInServerComponent);

  const officialSharing = await getOfficialSharingEditorData({
    entityRef: { entityType: 'character', entityId: characterId },
    user,
  }).catch(handleErrorInServerComponent);

  const initialLinks = character.attachedLinks
    .filter((l) => l !== '')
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
      <CharacterEdit
        character={character}
        relatedFiles={relatedFiles}
        initialLinks={initialLinks}
        avatarPictureUrl={maybeSignedPictureUrl}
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
