'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { isCommunitySharingActive } from '@shared/community-templates/community-sharing-state';
import { CommunityTemplateRequestWithEvents } from '@shared/community-templates/community-template-service';
import {
  categoriesSchema,
  federalStatesSchema,
  FileModel,
  gradeRangesSchema,
  imageGenerationLimitSchema,
  isImageGenerationLimitMissing,
  languagesSchema,
  LearningScenarioOptionalShareDataModel,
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
import { useCallback, useMemo, useRef } from 'react';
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
  STUDENT_EXERCISE_LENGTH_LIMIT,
  TEXT_INPUT_FIELDS_LENGTH_LIMIT,
  TEXT_INPUT_FIELDS_LENGTH_LIMIT_FOR_DETAILED_SETTINGS,
} from '@/configuration-text-inputs/const';
import { useEntitySharing } from '@/hooks/use-entity-sharing';
import { useForceReloadOnBrowserBackButton } from '@/hooks/use-force-reload-on-browser-back-button';
import { useFormAutosave } from '@/hooks/use-form-autosave';
import { usePendingChangesGuard } from '@/hooks/use-pending-changes-guard';

import {
  createNewLearningScenarioFromTemplateAction,
  deleteLearningScenarioAction,
  downloadFileFromLearningScenarioAction,
  linkFileToLearningScenarioAction,
} from '../../actions';
import {
  cancelCommunityTemplateRequestAction,
  createCommunityTemplateRequestAction,
  extendLearningScenarioShareExpirationAction,
  getLearningScenarioShareDataAction,
  getLearningScenarioSharingStateAction,
  removeFileFromLearningScenarioAction,
  sendMessageToEditorAction,
  shareLearningScenarioAction,
  unshareLearningScenarioAction,
  updateLearningScenarioAction,
  updateLearningScenarioSchoolSharingAction,
  updateLearningScenarioShareTokenPointsLimitAction,
  uploadAvatarPictureForLearningScenarioAction,
} from './actions';

type LearningScenarioTranslator = ReturnType<typeof useTranslations<'learning-scenarios'>>;

function createLearningScenarioFieldValidationConfig(t: LearningScenarioTranslator) {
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
    additionalInstructions: {
      maxLength: TEXT_INPUT_FIELDS_LENGTH_LIMIT_FOR_DETAILED_SETTINGS,
      maxLengthErrorMessage: t('instructions-max-length', {
        maxLength: TEXT_INPUT_FIELDS_LENGTH_LIMIT_FOR_DETAILED_SETTINGS,
      }),
    },
    studentExercise: {
      maxLength: STUDENT_EXERCISE_LENGTH_LIMIT,
      maxLengthErrorMessage: t('student-exercise-max-length', {
        maxLength: STUDENT_EXERCISE_LENGTH_LIMIT,
      }),
    },
  };
}

function createLearningScenarioFormValuesSchema(t: LearningScenarioTranslator) {
  return z
    .object({
      name: z.string().trim().min(1, t('name-required')),
      author: z.string(),
      description: z.string(),
      additionalInstructions: z.string(),
      studentExercise: z.string(),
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

export type LearningScenarioFormValues = z.infer<
  ReturnType<typeof createLearningScenarioFormValuesSchema>
>;

export function LearningScenarioEdit({
  learningScenario,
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
  learningScenario: LearningScenarioOptionalShareDataModel;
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
  const t = useTranslations('learning-scenarios');
  const tCommon = useTranslations('common');
  const tToast = useTranslations('learning-scenarios.toasts');
  const tChat = useTranslations('custom-chat');
  const learningScenarioFormValuesSchema = useMemo(
    () => createLearningScenarioFormValuesSchema(t),
    [t],
  );

  const { models, defaultModel } = useLlmModels();
  const maybeDefaultModelId = defaultModel?.id;
  const isModelAvailable =
    learningScenario.modelId && models.some((m) => m.id === learningScenario.modelId);
  const selectedModelId = isModelAvailable ? learningScenario.modelId : maybeDefaultModelId;
  const filterValues = extractFilterValues(learningScenario);

  const initialValues: LearningScenarioFormValues = {
    name: learningScenario.name,
    author: learningScenario.author ?? '',
    description: learningScenario.description ?? '',
    additionalInstructions: learningScenario.additionalInstructions ?? '',
    studentExercise: learningScenario.studentExercise ?? '',
    didacticCommentary: learningScenario.didacticCommentary,
    licenseInformation: learningScenario.licenseInformation,
    modelId: selectedModelId ?? '',
    schoolTypes: filterValues.schoolTypes,
    gradeRanges: filterValues.gradeRanges,
    subjects: filterValues.subjects,
    categories: filterValues.categories,
    federalStates: filterValues.federalStates,
    languages: filterValues.languages,
    isSchoolShared: learningScenario.isSchoolShared,
    isCommunityShared: isCommunitySharingActive({
      isCommunityShared: learningScenario.isCommunityShared,
      requestState: initialCommunityTemplateRequest?.state,
    }),
    hasLinkAccess: learningScenario.hasLinkAccess,
    isWebSearchEnabled: learningScenario.isWebSearchEnabled,
    webSearchScope: learningScenario.webSearchScope,
    webSearchIncludedDomains: learningScenario.webSearchIncludedDomains,
    isSpeechEnabled: learningScenario.isSpeechEnabled,
    voice: resolveInitialVoice(learningScenario.voice, speechVoices),
    speechOnly: learningScenario.speechOnly,
    isImageGenerationEnabled: learningScenario.isImageGenerationEnabled,
    imageGenerationLimit: learningScenario.imageGenerationLimit,
  };

  const {
    control,
    trigger,
    getValues,
    reset,
    setValue,
    formState: { isDirty },
  } = useForm<LearningScenarioFormValues>({
    resolver: zodResolver(learningScenarioFormValuesSchema),
    defaultValues: initialValues,
    mode: 'onBlur',
  });

  const { isSaving, hasSaveError, flushAutoSave, handleAutoSave } =
    useFormAutosave<LearningScenarioFormValues>({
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
        const updateResult = await updateLearningScenarioAction({
          learningScenarioId: learningScenario.id,
          data: {
            ...learningScenario,
            ...data,
            name: data.name.trim(),
            author: data.author,
            description: data.description ?? '',
            studentExercise: data.studentExercise ?? '',
            didacticCommentary: data.didacticCommentary.trimEnd(),
            licenseInformation: data.licenseInformation.trimEnd(),
            filterGroup: toFilterGroup(data),
            attachedLinks: attachedLinksRef.current,
          },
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
        createCommunityTemplateRequestAction({ learningScenarioId: learningScenario.id }),
      cancelCommunityTemplateRequest: () =>
        cancelCommunityTemplateRequestAction({ learningScenarioId: learningScenario.id }),
      sendMessageToEditor: (message) =>
        sendMessageToEditorAction({ learningScenarioId: learningScenario.id, message }),
      getEntitySharingState: () =>
        getLearningScenarioSharingStateAction({ learningScenarioId: learningScenario.id }),
      updateSchoolSharing: (isSchoolShared) =>
        updateLearningScenarioSchoolSharingAction({
          learningScenarioId: learningScenario.id,
          isSchoolShared,
        }),
    },
    onError: () => toast.error(tToast('edit-toast-error')),
    flushAutoSave,
  });

  const name = useWatch({ control, name: 'name' });
  const schoolTypes = useWatch({ control, name: 'schoolTypes' });
  const gradeRanges = useWatch({ control, name: 'gradeRanges' });
  const subjects = useWatch({ control, name: 'subjects' });
  const categories = useWatch({ control, name: 'categories' });
  const federalStates = useWatch({ control, name: 'federalStates' });
  const languages = useWatch({ control, name: 'languages' });
  const attachedLinksRef = useRef(learningScenario.attachedLinks);
  const isSchoolShared = useWatch({ control, name: 'isSchoolShared' });
  const isCommunityShared = useWatch({ control, name: 'isCommunityShared' });
  const hasLinkAccess = useWatch({ control, name: 'hasLinkAccess' });
  const official = useOfficialSharing({
    entityRef: { entityType: 'learningScenario', entityId: learningScenario.id },
    initialData: officialSharing,
  });
  const showShareInfo =
    (isSchoolShared || isCommunityShared || hasLinkAccess) && !learningScenario.suspended;

  const saveBeforeLeave = useCallback(async (): Promise<boolean> => {
    if (!isDirty) {
      return true;
    }

    const isSaved = await flushAutoSave();
    if (!isSaved) {
      toast.error(tToast('edit-toast-error'));
    }
    return isSaved;
  }, [flushAutoSave, isDirty, toast, tToast]);

  const { guardNavigation } = usePendingChangesGuard({
    hasPendingChanges: isDirty,
    onBeforePageLeave: saveBeforeLeave,
  });

  const handleUseChat = () => {
    guardNavigation(() => {
      router.push(`/learning-scenarios/d/${learningScenario.id}/`);
    });
  };

  const handleDuplicateLearningScenario = async () => {
    const createResult = await createNewLearningScenarioFromTemplateAction({
      templateId: learningScenario.id,
      duplicateLearningScenarioName: t('duplicate-name-format-string', {
        sourceName: name,
      }),
    });
    if (createResult.success) {
      guardNavigation(() => {
        router.push(`/learning-scenarios/editor/${createResult.value.id}`);
      });
    } else {
      toast.error(tToast('create-toast-error'));
    }
  };

  const handleDeleteLearningScenario = async () => {
    const deleteResult = await deleteLearningScenarioAction({ id: learningScenario.id });
    if (deleteResult.success) {
      toast.success(tToast('delete-toast-success'));
    } else {
      toast.error(tToast('delete-toast-error'));
    }
    guardNavigation(
      () => {
        router.push('/learning-scenarios');
      },
      { discardPendingChanges: deleteResult.success },
    );
  };

  const handleFileUploaded = async (data: { id: string; name: string; file: File }) => {
    const linkResult = await linkFileToLearningScenarioAction({
      fileId: data.id,
      learningScenarioId: learningScenario.id,
    });

    if (!linkResult.success) {
      toast.error(tToast('file-link-error'));
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    return removeFileFromLearningScenarioAction({
      learningScenarioId: learningScenario.id,
      fileId,
    });
  };

  const handleDownloadFile = async (fileId: string) => {
    return downloadFileFromLearningScenarioAction({
      learningScenarioId: learningScenario.id,
      fileId,
    });
  };

  const handleLinksChange = async (links: string[]) => {
    const result = await updateLearningScenarioAction({
      learningScenarioId: learningScenario.id,
      data: {
        ...learningScenario,
        attachedLinks: links,
      },
    });
    if (result.success) {
      attachedLinksRef.current = links;
    }
    return result;
  };

  async function handleUploadPicture(croppedImageBlob: Blob) {
    const result = await uploadAvatarPictureForLearningScenarioAction({
      learningScenarioId: learningScenario.id,
      croppedImageBlob,
    });

    if (result.success) {
      toast.success(tToast('image-toast-success'));
    }

    return result;
  }

  const actionButtons = (
    <CustomChatActions>
      <CustomChatActionUse onClick={handleUseChat} />
      {!learningScenario.suspended && (
        <CustomChatActionDuplicate onClick={handleDuplicateLearningScenario} />
      )}
      <CustomChatActionDelete
        onClick={handleDeleteLearningScenario}
        modalTitle={t('delete-modal-title')}
        modalDescription={t('delete-modal-description')}
      />
      <CustomChatActionFavorite
        entityRef={{ entityType: 'learningScenario', entityId: learningScenario.id }}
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
          href="/learning-scenarios"
          text={t('back-button')}
          aria-label={t('back-button-aria-label')}
          onClick={() => {
            guardNavigation(() => {
              router.push('/learning-scenarios');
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
        {learningScenario.suspended && <CustomChatSuspensionError info={t('suspension-error')} />}
        <CustomChatShareWithLearners
          expiredAt={learningScenario.expiredAt}
          manuallyStoppedAt={learningScenario.manuallyStoppedAt}
          maxUsageTimeLimit={learningScenario.maxUsageTimeLimit}
          tokenPointsLimit={learningScenario.tokenPointsLimit}
          usedBudget={usedBudget}
          maxBudget={maxBudget}
          budgetUsedBySharedChat={budgetUsedBySharedChat}
          onShare={(data) =>
            shareLearningScenarioAction({
              learningScenarioId: learningScenario.id,
              data: data as Parameters<typeof shareLearningScenarioAction>[0]['data'],
            })
          }
          onUnshare={() =>
            unshareLearningScenarioAction({
              learningScenarioId: learningScenario.id,
            })
          }
          onAddTime={(data) =>
            extendLearningScenarioShareExpirationAction({
              learningScenarioId: learningScenario.id,
              additionalTimeInMinutes: data.additionalTimeInMinutes,
            }).then((result) => {
              if (result.success) {
                return { success: true, expiredAt: result.value.expiredAt };
              }
              return { success: false };
            })
          }
          onAdjustTokenLimit={(data) =>
            updateLearningScenarioShareTokenPointsLimitAction({
              learningScenarioId: learningScenario.id,
              tokenPointsPercentageLimit: data.tokenPointsPercentageLimit,
            }).then((result) => {
              if (result.success) {
                return { success: true, tokenPointsLimit: result.value.tokenPointsLimit };
              }
              return { success: false };
            })
          }
          onPollShareData={() =>
            getLearningScenarioShareDataAction({
              learningScenarioId: learningScenario.id,
            })
          }
          shareUILink={`/learning-scenarios/editor/${learningScenario.id}/share`}
          sharingDisabled={!name || name.trim().length === 0}
        />

        <div className="flex flex-col gap-3">
          <CustomChatHeading2 text={t('configuration-heading')} />

          <CustomChatImageUpload
            avatarPictureUrl={avatarPictureUrl}
            isAiSimulated={isAiSimulated(categories)}
            onUploadPicture={handleUploadPicture}
          />

          <form
            id="learning-scenario-edit-form"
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
                    {...createLearningScenarioFieldValidationConfig(t).name}
                    label={t('name-label')}
                    placeholder={t('name-placeholder')}
                    autoFocusWhenEmpty
                    testId="learning-scenario-name-input"
                    onBlur={handleAutoSave}
                  />
                  <FormField
                    name="description"
                    control={control}
                    {...createLearningScenarioFieldValidationConfig(t).description}
                    label={t('description-label')}
                    placeholder={t('description-placeholder')}
                    testId="learning-scenario-description-input"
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
                    name="additionalInstructions"
                    control={control}
                    {...createLearningScenarioFieldValidationConfig(t).additionalInstructions}
                    label={t('instructions-label')}
                    labelAction={
                      <CustomChatInstructionsExampleDialog
                        descriptionContent={
                          <div className="whitespace-pre-line">
                            <RichText>
                              {(tags) => t.rich('instructions-placeholder', tags)}
                            </RichText>
                          </div>
                        }
                      />
                    }
                    placeholder={stripRichTextTags(t.raw('instructions-placeholder'))}
                    testId="learning-scenario-instructions-input"
                    onBlur={handleAutoSave}
                    type="textArea"
                    className="h-125"
                  />
                  <FormField
                    name="studentExercise"
                    control={control}
                    {...createLearningScenarioFieldValidationConfig(t).studentExercise}
                    label={t('student-exercise-label')}
                    tooltip={t('student-exercise-tooltip')}
                    placeholder={t('student-exercise-placeholder')}
                    testId="learning-scenario-student-exercise-input"
                    onBlur={handleAutoSave}
                    type="textArea"
                    className="h-27"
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
                  setLimit: (limit) =>
                    setValue('imageGenerationLimit', limit, { shouldDirty: true }),
                  onBlur: handleAutoSave,
                }}
              />
            )}

            <CustomShareSection
              control={control}
              schoolSharingName="isSchoolShared"
              communitySharingName="isCommunityShared"
              linkSharingName="hasLinkAccess"
              linkToShare={`/learning-scenarios/${learningScenario.id}`}
              onShareChange={handleSharingChange}
              sharingPending={isSharingPending}
              suspended={learningScenario.suspended}
              officialSharing={
                official.isAvailable && (
                  <OfficialSharingCheckbox
                    officialSharing={official}
                    disabled={learningScenario.suspended}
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
                    testId="learning-scenario-author-input"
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
              tooltip={tChat('didactic-commentary.heading-tooltip-learning-scenario')}
            />
            <CustomChatLicenseInformationEditView control={control} onBlur={handleAutoSave} />
          </form>
        </div>
      </CustomChatLayoutContainer>
    </>
  );
}
