'use client';

import { CheckCircleIcon, XCircleIcon } from '@phosphor-icons/react';
import { Card, CardContent } from '@ui/components/card';
import { Field, FieldError, FieldLabel } from '@ui/components/field';
import { Input } from '@ui/components/input';
import { Switch } from '@ui/components/switch';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { type Control, type FieldPath, useController } from 'react-hook-form';

import { useFederalState } from '../providers/federal-state-provider';
import { CustomChatHeading2 } from './custom-chat-heading2';

type ImageGenerationFields = { imageGenerationLimit: number | null };

function ImageGenerationSection({ children }: { children: ReactNode }) {
  const t = useTranslations('custom-chat.image-generation');
  const federalState = useFederalState();

  if (!federalState?.featureToggles.isImageGenerationEnabled) return null;

  return (
    <div className="flex flex-col gap-3 mt-10">
      <CustomChatHeading2 text={t('heading')} tooltip={t('heading-tooltip')} />
      <Card>
        <CardContent>{children}</CardContent>
      </Card>
    </div>
  );
}

export function CustomChatImageGenerationEditView<T extends ImageGenerationFields>({
  control,
  onSave,
}: {
  control: Control<T>;
  onSave: () => void;
}) {
  const t = useTranslations('custom-chat.image-generation');
  const { field, fieldState } = useController({
    control,
    name: 'imageGenerationLimit' as FieldPath<T>,
  });
  const limit = field.value;

  return (
    <ImageGenerationSection>
      <div className="flex flex-col gap-6">
        <Switch
          checked={limit !== null}
          aria-label={t('heading')}
          onCheckedChange={(checked) => {
            field.onChange(checked ? 1 : null);
            onSave();
          }}
        />
        {limit !== null && (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={field.name}>{t('limit-label')}</FieldLabel>
            <Input
              {...field}
              id={field.name}
              type="number"
              min={1}
              step={1}
              required
              className="w-40"
              value={Number.isNaN(limit) ? '' : limit}
              onChange={(event) => field.onChange(event.currentTarget.valueAsNumber)}
              onBlur={() => {
                field.onBlur();
                onSave();
              }}
              aria-invalid={fieldState.invalid}
              aria-describedby={fieldState.invalid ? 'image-limit-error' : undefined}
            />
            {fieldState.invalid && (
              <FieldError id="image-limit-error">{t('invalid-limit')}</FieldError>
            )}
          </Field>
        )}
      </div>
    </ImageGenerationSection>
  );
}

export function CustomChatImageGenerationView({ imageGenerationLimit }: ImageGenerationFields) {
  const t = useTranslations('custom-chat.image-generation');

  return (
    <ImageGenerationSection>
      <div className="flex items-center gap-2">
        {imageGenerationLimit === null ? (
          <>
            <XCircleIcon className="size-6.5 shrink-0 text-muted-foreground" />
            <span>{t('deactivated')}</span>
          </>
        ) : (
          <>
            <CheckCircleIcon className="size-6.5 shrink-0 text-success" />
            <span>{t('activated', { count: imageGenerationLimit })}</span>
          </>
        )}
      </div>
    </ImageGenerationSection>
  );
}
