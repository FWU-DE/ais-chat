'use client';

import { MagicWandIcon, SpinnerIcon } from '@phosphor-icons/react';
import { PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT, type PersonalContext } from '@shared/db/schema';
import { Button } from '@ui/components/button';
import { Label } from '@ui/components/label';
import { Switch } from '@ui/components/switch';
import { Textarea } from '@ui/components/textarea';
import { InfoTooltip } from '@ui/components/tooltip';
import { useTranslations } from 'next-intl';
import React from 'react';

import { RichText } from '@/components/common/rich-text';

export function PersonalContextSection({
  personalContext,
  onChange,
  onSave,
  isGenerating,
  onGenerate,
}: {
  personalContext: PersonalContext;
  onChange: (personalContext: PersonalContext) => void;
  onSave: (personalContext: PersonalContext) => void;
  isGenerating: boolean;
  onGenerate: () => void;
}) {
  const t = useTranslations('settings.personal-context');
  const switchId = React.useId();
  const contentId = React.useId();
  const descriptionId = React.useId();

  function handleToggle(isEnabled: boolean) {
    onSave({ ...personalContext, isEnabled });
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby={switchId}>
      <div className="flex items-center gap-3">
        <Switch
          id={switchId}
          checked={personalContext.isEnabled}
          onCheckedChange={handleToggle}
          aria-describedby={descriptionId}
          data-testid="settings-personal-context-switch"
        />
        <Label htmlFor={switchId} className="text-base">
          {t('label')}
        </Label>
      </div>
      <div id={descriptionId} className="flex flex-col gap-1 text-sm text-muted-foreground">
        <p>{t('description')}</p>
        <p>
          <RichText>{(tags) => t.rich('description-exclusion', tags)}</RichText>
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={onGenerate}
          disabled={isGenerating}
          aria-busy={isGenerating}
          data-testid="settings-personal-context-generate"
        >
          {/* Barlow sits low in its line box, so the icon is moved down to the text's optical center. */}
          {isGenerating ? (
            <SpinnerIcon className="size-4 translate-y-px animate-spin" aria-hidden="true" />
          ) : (
            <MagicWandIcon className="size-4 translate-y-px" aria-hidden="true" />
          )}
          {t('generate')}
        </Button>
        <InfoTooltip tooltip={t('generate-tooltip')} />
      </div>
      <Label htmlFor={contentId} className="sr-only">
        {t('content-label')}
      </Label>
      <Textarea
        id={contentId}
        value={personalContext.content}
        onChange={(event) => onChange({ ...personalContext, content: event.target.value })}
        onBlur={() => onSave(personalContext)}
        placeholder={t('placeholder')}
        disabled={isGenerating}
        maxLength={PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT}
        maxLengthErrorMessage={t('max-length', {
          maxLength: PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT.toLocaleString('de-DE'),
        })}
        className="field-sizing-fixed min-h-48 h-[40vh] resize-y"
        data-testid="settings-personal-context-input"
      />
    </section>
  );
}
