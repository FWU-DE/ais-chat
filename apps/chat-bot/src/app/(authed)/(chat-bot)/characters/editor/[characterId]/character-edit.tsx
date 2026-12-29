'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { isCommunitySharingActive } from '@shared/community-templates/community-sharing-state';
import { CommunityTemplateRequestWithEvents } from '@shared/community-templates/community-template-service';
import {
  categoriesSchema,
  CharacterOptionalShareDataModel,
  federalStatesSchema,
  FileModel,
  gradeRangesSchema,
  imageGenerationLimitSchema,
  isImageGenerationLimitMissing,
  languagesSchema,
  schoolTypesSchema,
  type SpeechVoice,
  subjectsSchema,
  webSearchScopeSchema,
} from '@shared/db/schema';
import { WebSource } from '@shared/db/types';
import type { OfficialSharingEditorData } from '@shared/official-templates/official-template-service';
import { Card, CardContent } from '@ui/components/card';
import { FieldGroup } from '@ui/components/field';
import { FormField } from '@ui/components/form/form-field';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import z from 'zod';

import { BackButton } from '@/components/common/back-button';
import { RichText, stripRichTextTags } from '@/components/common/rich-text';
import { useToast } from '@/components/common/toast';
import { isAiSimulated } from '@/components/custom-chat/ai-label/ai-label';
import { CustomChatActionDelete } from '@/components/custom-chat/custom-chat-action-delete';
import { CustomChatActionDuplicate } from '@/components/custom-chat/custom-chat-action-duplicate';
import { CustomChatActionFavorite } from '@/components/custom-chat/custom-chat-action-favorite';
import { CustomChatActionUse } from '@/components/custom-chat/custom-chat-action-use';
import { CustomChatActions } from '@/components/custom-chat/custom-chat-actions';
import { CustomChatHeaderContent } from '@/components/custom-chat/custom-chat-header-content';
import { CustomChatHeading2 } from '@/components/custom-chat/custom-chat-heading2';
import { CustomChatImageUpload } from '@/components/custom-chat/custom-chat-image-upload';
import { CustomChatInstructionsExampleDialog } from '@/components/custom-chat/custom-chat-instructions-example-dialog';
import { CustomChatLayoutContainer } from '@/components/custom-chat/custom-chat-layout-container';
import { CustomChatModelSelect } from '@/components/custom-chat/custom-chat-model-select';
import { CustomChatShareInfo } from '@/components/custom-chat/custom-chat-share-info';
import CustomShareSection from '@/components/custom-chat/custom-chat-share-section';
import { CustomChatSuspensionError } from '@/components/custom-chat/custom-chat-suspension-error';
import { CustomChatTitle } from '@/components/custom-chat/custom-chat-title';
import { CustomChatDidacticCommentaryEditView } from '@/components/custom-chat/didactic-commentary/custom-chat-didactic-commentary-edit-view';
import { CustomChatFilesAndLinks } from '@/components/custom-chat/files-and-links/custom-chat-files-and-links';
import FilterSelectSection from '@/components/custom-chat/filter/custom-chat-filter-select-section';
import {
  extractFilterValues,
  toFilterGroup,
} from '@/components/custom-chat/filter/custom-chat-filter-utils';
import { CustomChatImageGenerationEditView } from '@/components/custom-chat/image-generation/custom-chat-image-generation-edit-view';
import { CustomChatLicenseInformationEditView } from '@/components/custom-chat/license-information/custom-chat-license-information-edit-view';
import { CustomChatShareWithLearners } from '@/components/custom-chat/share-with-learners/custom-chat-share-with-learners';
import { CommunityTemplateRequest } from '@/components/custom-chat/sharing/community-template-request';
import {
  OfficialFederalStatesSelect,
  OfficialSharingCheckbox,
  useOfficialSharing,
} from '@/components/custom-chat/sharing/official-sharing';
import { CustomChatSpeechEditView } from '@/components/custom-chat/speech/custom-chat-speech-edit-view';
import { resolveInitialVoice } from '@/components/custom-chat/speech/resolve-initial-voice';
import { CustomChatWebSearchEditView } from '@/components/custom-chat/web-search/custom-chat-web-search-edit-view';
import { useLlmModels } from '@/components/providers/llm-model-provider';
import {
  DIDACTIC_COMMENTARY_LENGTH_LIMIT,
  LICENSE_INFORMATION_LENGTH_LIMIT,
  SMALL_TEXT_INPUT_FIELDS_LIMIT,
  TEXT_INPUT_FIELDS_LENGTH_LIMIT,
  TEXT_INPUT_FIELDS_LENGTH_LIMIT_FOR_DETAILED_SETTINGS,
} from '@/configuration-text-inputs/const';
import { useEntitySharing } from '@/hooks/use-entity-sharing';
import { useForceReloadOnBrowserBackButton } from '@/hooks/use-force-reload-on-browser-back-button';
import { useFormAutosave } from '@/hooks/use-form-autosave';
import { usePendingChangesGuard } from '@/hooks/use-pending-changes-guard';

import { createNewCharacterAction } from '../../actions';
import {
  cancelCommunityTemplateRequestAction,
  createCommunityTemplateRequestAction,
  deleteCharacterAction,
  deleteFileMappingAndEntityAction,
  downloadFileFromCharacterAction,
  extendCharacterShareExpirationAction,
  getCharacterShareDataAction,
  getCharacterSharingStateAction,
  linkFileToCharacterAction,
  sendMessageToEditorAction,
  shareCharacterAction,
  unshareCharacterAction,
  updateCharacterAction,
  updateCharacterSchoolSharingAction,
  updateCharacterShareTokenPointsLimitAction,
  uploadAvatarPictureForCharacterAction,
} from './actions';

type CharacterTranslator = ReturnType<typeof useTranslations<'characters'>>;

function createCharacterFieldValidationConfig(t: CharacterTranslator) {
  return {
    name: {
      required: true,
      maxLength: SMALL_TEXT_INPUT_FIELDS_LIMIT,
      maxLengthErrorMessage: t('name-max-length', {
        maxLength: SMALL_TEXT_INPUT_FIELDS_LIMIT,
      }),
    },
    description: {
      maxLength: TEXT_INPUT_FIELDS_LENGTH_LIMIT,
      maxLengthErrorMessage: t('description-max-length', {
        maxLength: TEXT_INPUT_FIELDS_LENGTH_LIMIT,
      }),
    },
    instructions: {
      maxLength: TEXT_INPUT_FIELDS_LENGTH_LIMIT_FOR_DETAILED_SETTINGS,
      maxLengthErrorMessage: t('instructions-max-length', {
        maxLength: TEXT_INPUT_FIELDS_LENGTH_LIMIT_FOR_DETAILED_SETTINGS,
      }),
    },
    initialMessage: {
      maxLength: TEXT_INPUT_FIELDS_LENGTH_LIMIT,
      maxLengthErrorMessage: t('initial-message-max-length', {
        maxLength: TEXT_INPUT_FIELDS_LENGTH_LIMIT,
      }),
    },
  };
}

function createCharacterFormValuesSchema(t: CharacterTranslator) {
  return z
    .object({
      name: z.string().trim().min(1, t('name-required')),
      author: z.string(),
      description: z.string(),
      instructions: z.string(),
      initialMessage: z.string(),
      didacticCommentary: z.string().max(DIDACTIC_COMMENTARY_LENGTH_LIMIT),
      licenseInformation: z.string().max(LICENSE_INFORMATION_LENGTH_LIMIT),
      modelId: z.string(),
      schoolTypes: z.array(schoolTypesSchema),
      gradeRanges: z.array(gradeRangesSchema),
      subjects: z.array(subjectsSchema),
      categories: z.array(categoriesSchema),
      federalStates: z.array(federalStatesSchema),
      languages: z.array(languagesSchema),
      isSchoolShared: z.boolean(),
      isCommunityShared: z.boolean(),
      hasLinkAccess: z.boolean(),
      isWebSearchEnabled: z.boolean(),
      webSearchScope: webSearchScopeSchema,
      webSearchIncludedDomains: z.array(z.string()),
      isSpeechEnabled: z.boolean(),
      voice: z.string(),
      speechOnly: z.boolean(),
      isImageGenerationEnabled: z.boolean(),
      imageGenerationLimit: imageGenerationLimitSchema,
    })
    .superRefine((values, ctx) => {
      if (isImageGenerationLimitMissing(values)) {
        ctx.addIssue({
          code: 'custom',
          message: t('image-limit-required'),
          path: ['imageGenerationLimit'],
        });
      }
    });
}

export type CharacterFormValues = z.infer<ReturnType<typeof createCharacterFormValuesSchema>>;

export function CharacterEdit({
  character,
  relatedFiles,
  initialLinks,
  avatarPictureUrl,
  initialCommunityTemplateRequest,
  usedBudget,
  maxBudget,
  budgetUsedBySharedChat,
  isWebSearchAvailable,
  isSpeechAvailable,
  isImageGenerationAvailable,
  speechVoices,
  initialIsFavorite,
  officialSharing,
}: {
  character: CharacterOptionalShareDataModel;
  relatedFiles: FileModel[];
  initialLinks: WebSource[];
  avatarPictureUrl?: string;
  initialCommunityTemplateRequest: CommunityTemplateRequestWithEvents | null;
  usedBudget: number;
  maxBudget: number;
  budgetUsedBySharedChat: number;
  isWebSearchAvailable: boolean;
  isSpeechAvailable: boolean;
  isImageGenerationAvailable: boolean;
  speechVoices: SpeechVoice[];
  initialIsFavorite: boolean;
  officialSharing: OfficialSharingEditorData | null;
}) {
  useForceReloadOnBrowserBackButton();
  const router = useRouter();
  const toast = useToast();
  const t = useTranslations('characters');
  const tCommon = useTranslations('common');
  const tChat = useTranslations('custom-chat');
  const characterFormValuesSchema = useMemo(() => createCharacterFormValuesSchema(t), [t]);

  const { models, defaultModel } = useLlmModels();
  const maybeDefaultModelId = defaultModel?.id;
  const isModelAvailable = character.modelId && models.some((m) => m.id === character.modelId);
  const selectedModelId = isModelAvailable ? character.modelId : maybeDefaultModelId;
  const filterValues = extractFilterValues(character);

  const initialValues: CharacterFormValues = {
    name: character.name,
    author: character.author ?? '',
    description: character.description ?? '',
    instructions: character.instructions ?? '',
    initialMessage: character.initialMessage ?? '',
    didacticCommentary: character.didacticCommentary,
    licenseInformation: character.licenseInformation,
    modelId: selectedModelId ?? '',
    schoolTypes: filterValues.schoolTypes,
    gradeRanges: filterValues.gradeRanges,
    subjects: filterValues.subjects,
    categories: filterValues.categories,
    federalStates: filterValues.federalStates,
    languages: filterValues.languages,
    isSchoolShared: character.isSchoolShared,
    isCommunityShared: isCommunitySharingActive({
      isCommunityShared: character.isCommunityShared,
      requestState: initialCommunityTemplateRequest?.state,
    }),
    hasLinkAccess: character.hasLinkAccess,
    isWebSearchEnabled: character.isWebSearchEnabled,
    webSearchScope: character.webSearchScope,
    webSearchIncludedDomains: character.webSearchIncludedDomains,
    isSpeechEnabled: character.isSpeechEnabled,
    voice: resolveInitialVoice(character.voice, speechVoices),
    speechOnly: character.speechOnly,
    isImageGenerationEnabled: character.isImageGenerationEnabled,
    imageGenerationLimit: character.imageGenerationLimit,
  };

  const {
    control,
    trigger,
    getValues,
    reset,
    setValue,
    formState: { isDirty },
  } = useForm<CharacterFormValues>({
    resolver: zodResolver(characterFormValuesSchema),
    defaultValues: initialValues,
    mode: 'onBlur',
  });

  const { isSaving, hasSaveError, flushAutoSave, handleAutoSave } =
    useFormAutosave<CharacterFormValues>({
      initialValues,
      isDirty,
      getValues,
      reset: (values) => {
        reset({
          ...values,
          name: values.name.trim(),
          didacticCommentary: values.didacticCommentary.trimEnd(),
          licenseInformation: values.licenseInformation.trimEnd(),
        });
      },
      validate: trigger,
      saveValues: async (data) => {
        // isSchoolShared/isCommunityShared are handled separately in handleSharingChange
        // attachedLinks are handled separately in handleLinksChange
        const updateResult = await updateCharacterAction({
          id: character.id,
          name: data.name.trim(),
          author: data.author,
          description: data.description,
          instructions: data.instructions,
          initialMessage: data.initialMessage,
          didacticCommentary: data.didacticCommentary.trimEnd(),
          licenseInformation: data.licenseInformation.trimEnd(),
          modelId: data.modelId,
          filterGroup: toFilterGroup(data),
          hasLinkAccess: data.hasLinkAccess,
          isWebSearchEnabled: data.isWebSearchEnabled,
          webSearchScope: data.webSearchScope,
          webSearchIncludedDomains: data.webSearchIncludedDomains,
          isSpeechEnabled: data.isSpeechEnabled,
          voice: data.voice,
          speechOnly: data.speechOnly,
          isImageGenerationEnabled: data.isImageGenerationEnabled,
          imageGenerationLimit: data.imageGenerationLimit,
        });

        return updateResult.success;
      },
    });

  const {
    communityTemplateRequest,
    createCommunityTemplateRequest,
    sendMessageToEditor,
    handleSharingChange,
    isSharingPending,
  } = useEntitySharing({
    setValue,
    initialRequest: initialCommunityTemplateRequest,
    actions: {
      createCommunityTemplateRequest: () =>
        createCommunityTemplateRequestAction({ characterId: character.id }),
      cancelCommunityTemplateRequest: () =>
        cancelCommunityTemplateRequestAction({ characterId: character.id }),
      sendMessageToEditor: (message) =>
        sendMessageToEditorAction({ characterId: character.id, message }),
      getEntitySharingState: () => getCharacterSharingStateAction({ characterId: character.id }),
      updateSchoolSharing: (isSchoolShared) =>
        updateCharacterSchoolSharingAction({ characterId: character.id, isSchoolShared }),
    },
    onError: () => toast.error(t('toasts.edit-toast-error')),
    flushAutoSave,
  });

  const name = useWatch({ control, name: 'name' });
  const schoolTypes = useWatch({ control, name: 'schoolTypes' });
  const gradeRanges = useWatch({ control, name: 'gradeRanges' });
  const subjects = useWatch({ control, name: 'subjects' });
  const categories = useWatch({ control, name: 'categories' });
  const federalStates = useWatch({ control, name: 'federalStates' });
  const languages = useWatch({ control, name: 'languages' });
  const isSchoolShared = useWatch({ control, name: 'isSchoolShared' });
  const isCommunityShared = useWatch({ control, name: 'isCommunityShared' });
  const hasLinkAccess = useWatch({ control, name: 'hasLinkAccess' });
  const official = useOfficialSharing({
    entityRef: { entityType: 'character', entityId: character.id },
    initialData: officialSharing,
  });
  const showShareInfo =
    (isSchoolShared || isCommunityShared || hasLinkAccess) && !character.suspended;

  const saveBeforeLeave = useCallback(async (): Promise<boolean> => {
    if (!isDirty) {
      return true;
    }

    const isSaved = await flushAutoSave();
    if (!isSaved) {
      toast.error(t('toasts.edit-toast-error'));
    }
    return isSaved;
  }, [flushAutoSave, isDirty, toast, t]);

  const { guardNavigation } = usePendingChangesGuard({
    hasPendingChanges: isDirty,
    onBeforePageLeave: saveBeforeLeave,
  });

  const handleUseChat = () => {
    guardNavigation(() => {
      router.push(`/characters/d/${character.id}/`);
    });
  };

  const handleDuplicateCharacter = async () => {
    const createResult = await createNewCharacterAction({
      templateId: character.id,
      duplicateCharacterName: t('duplicate-name-format-string', {
        sourceName: name,
      }),
    });
    if (createResult.success) {
      guardNavigation(() => {
        router.push(`/characters/editor/${createResult.value.id}?create=true`);
      });
    } else {
      toast.error(t('toasts.create-toast-error'));
    }
  };

  const handleDeleteCharacter = async () => {
    const deleteResult = await deleteCharacterAction({ characterId: character.id });
    if (deleteResult.success) {
      toast.success(t('toasts.delete-toast-success'));
    }
    if (!deleteResult.success) {
      toast.error(t('toasts.delete-toast-error'));
    }
    guardNavigation(
      () => {
        router.push('/characters');
      },
      { discardPendingChanges: deleteResult.success },
    );
  };

  const handleFileUploaded = async (data: { id: string; name: string; file: File }) => {
    const linkResult = await linkFileToCharacterAction({
      fileId: data.id,
      characterId: character.id,
    });

    if (!linkResult.success) {
      toast.error(t('toasts.file-link-error'));
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    return deleteFileMappingAndEntityAction({
      characterId: character.id,
      fileId,
    });
  };

  const handleDownloadFile = async (fileId: string) => {
    return downloadFileFromCharacterAction({ characterId: character.id, fileId });
  };

  const handleLinksChange = async (links: string[]) => {
    return updateCharacterAction({ id: character.id, attachedLinks: links });
  };

  async function handleUploadPicture(croppedImageBlob: Blob) {
    const result = await uploadAvatarPictureForCharacterAction({
      characterId: character.id,
      croppedImageBlob,
    });

    if (result.success) {
      toast.success(t('toasts.edit-toast-success'));
    }

    return result;
  }

  const actionButtons = (
    <CustomChatActions>
      <CustomChatActionUse onClick={handleUseChat} />
      {!character.suspended && <CustomChatActionDuplicate onClick={handleDuplicateCharacter} />}
      <CustomChatActionDelete
        onClick={handleDeleteCharacter}
        modalTitle={t('delete-modal-title')}
        modalDescription={t('delete-modal-description')}
      />
      <CustomChatActionFavorite
        entityRef={{ entityType: 'character', entityId: character.id }}
        initialIsFavorite={initialIsFavorite}
      />
    </CustomChatActions>
  );

  return (
    <>
      <CustomChatHeaderContent
        isDirty={isDirty}
        isSubmitting={isSaving}
        hasSaveError={hasSaveError}
      />
      <CustomChatLayoutContainer>
        <BackButton
          href="/characters"
          text={t('back-button')}
          aria-label={t('back-button-aria-label')}
          onClick={() => {
            guardNavigation(() => {
              router.push('/characters');
            });
          }}
        />
        <CustomChatTitle title={name} />
        <div className="flex flex-wrap items-start gap-3">{actionButtons}</div>
        {showShareInfo && (
          <CustomChatShareInfo
            href="#share-settings"
            info={t('sharing-info')}
            linkText={t('sharing-settings')}
          />
        )}
        {character.suspended && <CustomChatSuspensionError info={t('suspension-error')} />}
        <CustomChatShareWithLearners
          expiredAt={character.expiredAt}
          manuallyStoppedAt={character.manuallyStoppedAt}
          maxUsageTimeLimit={character.maxUsageTimeLimit}
          tokenPointsLimit={character.tokenPointsLimit}
          usedBudget={usedBudget}
          budgetUsedBySharedChat={budgetUsedBySharedChat}
          maxBudget={maxBudget}
          onShare={(data) =>
            shareCharacterAction({
              id: character.id,
              tokenPointsPercentageLimit: data.tokenPointsPercentageLimit,
              usageTimeLimit: data.usageTimeLimit,
            })
          }
          onUnshare={() =>
            unshareCharacterAction({
              characterId: character.id,
            })
          }
          onAddTime={async (data) => {
            const result = await extendCharacterShareExpirationAction({
              characterId: character.id,
              additionalTimeInMinutes: data.additionalTimeInMinutes,
            });
            if (result.success) {
              return { success: true, expiredAt: result.value.expiredAt };
            }
            return { success: false };
          }}
          onAdjustTokenLimit={async (data) => {
            const result = await updateCharacterShareTokenPointsLimitAction({
              characterId: character.id,
              tokenPointsPercentageLimit: data.tokenPointsPercentageLimit,
            });
            if (result.success) {
              return { success: true, tokenPointsLimit: result.value.tokenPointsLimit };
            }
            return { success: false };
          }}
          onPollShareData={() =>
            getCharacterShareDataAction({
              characterId: character.id,
            })
          }
          shareUILink={`/characters/editor/${character.id}/share`}
          sharingDisabled={!name || name.trim().length === 0}
        />

        <div className="flex flex-col gap-3">
          <CustomChatHeading2 text={t('configuration-heading')} />

          <CustomChatImageUpload
            avatarPictureUrl={avatarPictureUrl}
            isAiSimulated={isAiSimulated(categories)}
            onUploadPicture={handleUploadPicture}
          />
        </div>

        <form
          id="character-edit-form"
          onSubmit={(event) => {
            event.preventDefault();
            handleAutoSave();
          }}
        >
          <Card>
            <CardContent>
              <FieldGroup>
                <FormField
                  name="name"
                  control={control}
                  {...createCharacterFieldValidationConfig(t).name}
                  label={t('name-label')}
                  placeholder={t('name-placeholder')}
                  autoFocusWhenEmpty
                  testId="character-name-input"
                  onBlur={handleAutoSave}
                />
                <FormField
                  name="description"
                  control={control}
                  {...createCharacterFieldValidationConfig(t).description}
                  label={t('description-label')}
                  placeholder={t('description-placeholder')}
                  testId="character-description-input"
                  onBlur={handleAutoSave}
                  type="textArea"
                  className="h-27 resize-none"
                />
                <CustomChatModelSelect
                  models={models}
                  selectedModelId={selectedModelId ?? undefined}
                  onValueChange={(value) => {
                    setValue('modelId', value, { shouldDirty: true });
                    void flushAutoSave();
                  }}
                />
                <FormField
                  name="instructions"
                  control={control}
                  {...createCharacterFieldValidationConfig(t).instructions}
                  label={t('instructions-label')}
                  labelAction={
                    <CustomChatInstructionsExampleDialog
                      descriptionContent={
                        <div className="whitespace-pre-line">
                          <RichText>{(tags) => t.rich('instructions-placeholder', tags)}</RichText>
                        </div>
                      }
                    />
                  }
                  placeholder={stripRichTextTags(t.raw('instructions-placeholder'))}
                  testId="character-instructions-input"
                  onBlur={handleAutoSave}
                  type="textArea"
                  className="h-125"
                />
                <FormField
                  name="initialMessage"
                  control={control}
                  {...createCharacterFieldValidationConfig(t).initialMessage}
                  label={t('initial-message-label')}
                  tooltip={t('initial-message-tooltip')}
                  placeholder={t('initial-message-placeholder')}
                  testId="character-initial-message-input"
                  onBlur={handleAutoSave}
                  type="textArea"
                  className="h-27 resize-none"
                />
              </FieldGroup>
            </CardContent>
          </Card>

          <CustomChatFilesAndLinks
            initialFiles={relatedFiles}
            onFileUploaded={handleFileUploaded}
            onDeleteFile={handleDeleteFile}
            initialLinks={initialLinks}
            onLinksChange={handleLinksChange}
            onDownloadFile={handleDownloadFile}
          />

          {isWebSearchAvailable && (
            <CustomChatWebSearchEditView
              control={control}
              onCheckedChange={() => {
                void flushAutoSave();
              }}
              onChange={() => {
                void flushAutoSave();
              }}
            />
          )}

          {isSpeechAvailable && (
            <CustomChatSpeechEditView
              control={control}
              voices={speechVoices}
              onCheckedChange={() => {
                void flushAutoSave();
              }}
              onVoiceChange={() => {
                void flushAutoSave();
              }}
              onSpeechOnlyChange={() => {
                void flushAutoSave();
              }}
            />
          )}

          {isImageGenerationAvailable && (
            <CustomChatImageGenerationEditView
              control={control}
              onCheckedChange={() => {
                void flushAutoSave();
              }}
              limit={{
                control,
                getLimit: () => getValues('imageGenerationLimit'),
                setLimit: (limit) => setValue('imageGenerationLimit', limit, { shouldDirty: true }),
                onBlur: handleAutoSave,
              }}
            />
          )}

          <CustomShareSection
            control={control}
            schoolSharingName="isSchoolShared"
            communitySharingName="isCommunityShared"
            linkSharingName="hasLinkAccess"
            linkToShare={`/characters/${character.id}`}
            onShareChange={handleSharingChange}
            sharingPending={isSharingPending}
            suspended={character.suspended}
            officialSharing={
              official.isAvailable && (
                <OfficialSharingCheckbox
                  officialSharing={official}
                  disabled={character.suspended}
                />
              )
            }
          >
            {(isSchoolShared || isCommunityShared || hasLinkAccess || official.isGlobal) && (
              <>
                <FormField
                  name="author"
                  control={control}
                  label={tCommon('author-form-label')}
                  placeholder={tCommon('author-form-placeholder')}
                  tooltip={tCommon('author-form-tooltip')}
                  testId="character-author-input"
                  onBlur={handleAutoSave}
                />
                {official.isGlobal && <OfficialFederalStatesSelect officialSharing={official} />}
              </>
            )}
          </CustomShareSection>
          {communityTemplateRequest && (
            <CommunityTemplateRequest
              requestWithEvents={communityTemplateRequest}
              onResubmit={createCommunityTemplateRequest}
              onSendMessage={sendMessageToEditor}
            />
          )}
          <FilterSelectSection
            values={{
              schoolTypes,
              gradeRanges,
              subjects,
              categories,
              federalStates,
              languages,
            }}
            onSchoolTypesChange={(values) => {
              setValue('schoolTypes', values, { shouldDirty: true });
              void flushAutoSave();
            }}
            onGradeRangesChange={(values) => {
              setValue('gradeRanges', values, { shouldDirty: true });
              void flushAutoSave();
            }}
            onSubjectsChange={(values) => {
              setValue('subjects', values, { shouldDirty: true });
              void flushAutoSave();
            }}
            onCategoriesChange={(values) => {
              setValue('categories', values, { shouldDirty: true });
              void flushAutoSave();
            }}
            onFederalStatesChange={(values) => {
              setValue('federalStates', values, { shouldDirty: true });
              void flushAutoSave();
            }}
            onLanguagesChange={(values) => {
              setValue('languages', values, { shouldDirty: true });
              void flushAutoSave();
            }}
          />
          <CustomChatDidacticCommentaryEditView
            control={control}
            onBlur={handleAutoSave}
            tooltip={tChat('didactic-commentary.heading-tooltip-character')}
          />
          <CustomChatLicenseInformationEditView control={control} onBlur={handleAutoSave} />
        </form>
      </CustomChatLayoutContainer>
    </>
  );
}
