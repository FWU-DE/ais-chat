'use client';

import { useTranslations } from 'next-intl';
import React from 'react';

import { generatePersonalContextAction } from '@/app/(authed)/(chat-bot)/actions';
import { useToast } from '@/components/common/toast';
import { getErrorMessageByType } from '@/error/get-error-message-by-type';

/**
 * Generates a personal context suggestion. The generation can't be cancelled, so a result that
 * arrives after the dialog was closed (`dialogSessionRef` changed) is dropped.
 */
export function usePersonalContextGeneration({
  dialogSessionRef,
  getCurrentContent,
  onGenerated,
}: {
  dialogSessionRef: React.RefObject<number>;
  getCurrentContent: () => string;
  onGenerated: (content: string) => void;
}) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const toast = useToast();
  const [isGenerating, setIsGenerating] = React.useState(false);

  function getErrorMessage(error: unknown) {
    if (
      error !== null &&
      typeof error === 'object' &&
      'name' in error &&
      error.name === 'PersonalContextNoSourceError'
    ) {
      return t('personal-context.generate-no-chats');
    }
    return getErrorMessageByType(error) === 'rate-limit-error'
      ? tCommon('rate-limit-error')
      : tCommon('generic-error');
  }

  async function generate() {
    const dialogSession = dialogSessionRef.current;
    setIsGenerating(true);
    try {
      const result = await generatePersonalContextAction({ currentContent: getCurrentContent() });
      if (dialogSession !== dialogSessionRef.current) {
        return;
      }
      if (result.success) {
        onGenerated(result.value);
        toast.success(t('personal-context.generate-success'));
      } else {
        toast.error(getErrorMessage(result.error));
      }
    } catch {
      if (dialogSession === dialogSessionRef.current) {
        toast.error(tCommon('generic-error'));
      }
    } finally {
      if (dialogSession === dialogSessionRef.current) {
        setIsGenerating(false);
      }
    }
  }

  return { isGenerating, setIsGenerating, generate };
}
