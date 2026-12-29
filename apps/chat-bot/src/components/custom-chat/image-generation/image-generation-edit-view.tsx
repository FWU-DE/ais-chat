'use client';

import { DEFAULT_IMAGE_GENERATION_LIMIT } from '@shared/db/schema';
import { Field, FieldDescription, FieldError, FieldLabel } from '@ui/components/field';
import { Input } from '@ui/components/input';
import { Switch } from '@ui/components/switch';
import { useTranslations } from 'next-intl';
import { Control, Controller, FieldPath, FieldValues, useController } from 'react-hook-form';

import type { ImageGenerationFields, ImageGenerationLimitFields } from './image-generation.types';

export type ImageGenerationEditViewProps<TFieldValues extends FieldValues = FieldValues> = {
  onCheckedChange: () => void;
  /** Assistants have no limit, so they omit it. */
  limit?: {
    control: Control<TFieldValues & ImageGenerationLimitFields>;
    /** Fills the default when the option is switched on without a limit. */
    setLimit: (limit: number) => void;
    getLimit: () => number | null;
    onBlur: () => void;
  };
  control: Control<TFieldValues & ImageGenerationFields>;
};

export function ImageGenerationEditView<TFieldValues extends FieldValues = FieldValues>(
  props: ImageGenerationEditViewProps<TFieldValues>,
) {
  const t = useTranslations('custom-chat.image-generation');
  const { field, fieldState } = useController({
    name: 'isImageGenerationEnabled' as FieldPath<TFieldValues & ImageGenerationFields>,
    control: props.control,
  });

  return (
    <div className="flex flex-col gap-6">
      <Switch
        checked={field.value === true}
        onCheckedChange={(checked) => {
          field.onChange(checked);
          if (checked && props.limit && props.limit.getLimit() === null) {
            props.limit.setLimit(DEFAULT_IMAGE_GENERATION_LIMIT);
          }
          props.onCheckedChange();
        }}
        aria-label={t('heading')}
        aria-invalid={fieldState.invalid}
        data-testid="image-generation-switch"
      />
      {field.value === true && props.limit !== undefined && (
        <Controller
          name={'imageGenerationLimit' as FieldPath<TFieldValues & ImageGenerationLimitFields>}
          control={props.limit.control}
          render={({ field: limitField, fieldState: limitState }) => (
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
          )}
        />
      )}
    </div>
  );
}
