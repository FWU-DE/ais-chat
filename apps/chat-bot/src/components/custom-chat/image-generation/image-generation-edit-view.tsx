'use client';

import { DEFAULT_IMAGE_GENERATION_LIMIT, imageGenerationLimitSchema } from '@shared/db/schema';
import { Field, FieldDescription, FieldError, FieldLabel } from '@ui/components/field';
import { Input } from '@ui/components/input';
import { Switch } from '@ui/components/switch';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef } from 'react';
import {
  Control,
  Controller,
  FieldPath,
  FieldValues,
  useController,
  useWatch,
} from 'react-hook-form';

import type { ImageGenerationFields, ImageGenerationLimitFields } from './image-generation.types';

export type ImageGenerationEditViewProps<TFieldValues extends FieldValues = FieldValues> = {
  onCheckedChange: () => void;
  /** Assistants have no limit, so they omit it. */
  limit?: {
    control: Control<TFieldValues & ImageGenerationLimitFields>;
    getLimit: () => number | null;
    setLimit: (limit: number) => void;
    onBlur: () => void;
  };
  control: Control<TFieldValues & ImageGenerationFields>;
};

const isValidLimit = (value: unknown): value is number =>
  imageGenerationLimitSchema.safeParse(value).success;

function LastValidLimitTracker<TFieldValues extends FieldValues>({
  control,
  onValidLimit,
}: {
  control: Control<TFieldValues & ImageGenerationLimitFields>;
  onValidLimit: (limit: number) => void;
}) {
  const value = useWatch({
    control,
    name: 'imageGenerationLimit' as FieldPath<TFieldValues & ImageGenerationLimitFields>,
  });

  useEffect(() => {
    if (isValidLimit(value)) onValidLimit(value);
  }, [value, onValidLimit]);

  return null;
}

export function ImageGenerationEditView<TFieldValues extends FieldValues = FieldValues>(
  props: ImageGenerationEditViewProps<TFieldValues>,
) {
  const t = useTranslations('custom-chat.image-generation');
  const { field, fieldState } = useController({
    name: 'isImageGenerationEnabled' as FieldPath<TFieldValues & ImageGenerationFields>,
    control: props.control,
  });

  const lastValidLimit = useRef(DEFAULT_IMAGE_GENERATION_LIMIT);
  const rememberValidLimit = useCallback((limit: number) => {
    lastValidLimit.current = limit;
  }, []);

  return (
    <div className="flex flex-row items-center gap-6">
      {props.limit !== undefined && (
        <LastValidLimitTracker control={props.limit.control} onValidLimit={rememberValidLimit} />
      )}
      <Switch
        checked={field.value === true}
        onCheckedChange={(checked) => {
          field.onChange(checked);
          // An invalid hidden limit would block saving the disabled option.
          if (!checked && props.limit && !isValidLimit(props.limit.getLimit())) {
            props.limit.setLimit(lastValidLimit.current);
          }
          props.onCheckedChange();
        }}
        aria-label={t('heading')}
        aria-invalid={fieldState.invalid}
        data-testid="image-generation-switch"
      />
      {props.limit !== undefined && (
        <Controller
          name={'imageGenerationLimit' as FieldPath<TFieldValues & ImageGenerationLimitFields>}
          control={props.limit.control}
          render={({ field: limitField, fieldState: limitState }) =>
            // An invalid limit blocks every autosave, so it stays visible until it is fixed.
            field.value !== true && !limitState.invalid ? (
              <></>
            ) : (
              <Field data-invalid={limitState.invalid}>
                <FieldLabel htmlFor={limitField.name} required>
                  {t('limit-label')}
                </FieldLabel>
                <FieldDescription>{t('limit-description')}</FieldDescription>
                <Input
                  id={limitField.name}
                  name={limitField.name}
                  ref={limitField.ref}
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  wrapperClassName="max-w-48"
                  autoComplete="off"
                  value={(limitField.value as number | null) ?? ''}
                  required
                  aria-invalid={limitState.invalid}
                  data-testid="image-generation-limit-input"
                  onChange={(e) =>
                    limitField.onChange(e.target.value === '' ? null : e.target.valueAsNumber)
                  }
                  onBlur={() => {
                    limitField.onBlur();
                    props.limit?.onBlur();
                  }}
                  onWheel={(e) => e.currentTarget.blur()}
                />
                {limitState.invalid && <FieldError errors={[{ message: t('limit-invalid') }]} />}
              </Field>
            )
          }
        />
      )}
    </div>
  );
}
