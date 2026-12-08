'use client';

import type { SpeechVoice } from '@shared/db/schema';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui/components/select';
import { Switch } from '@ui/components/switch';
import { InfoTooltip } from '@ui/components/tooltip';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Control, FieldPath, FieldValues, useController } from 'react-hook-form';

import type { SpeechFields } from './speech.types';
import { SpeechVoicePreviewButton } from './speech-voice-preview-button';

export type SpeechEditViewProps<TFieldValues extends FieldValues = FieldValues> = {
  onCheckedChange: (checked: boolean) => void;
  onVoiceChange?: (voice: string) => void;
  onSpeechOnlyChange?: (checked: boolean) => void;
  voices: SpeechVoice[];
  control: Control<TFieldValues & SpeechFields>;
};

export function SpeechEditView<TFieldValues extends FieldValues = FieldValues>(
  props: SpeechEditViewProps<TFieldValues>,
) {
  const t = useTranslations('custom-chat.speech');
  const voiceSelectId = useId();
  const speechOnlySwitchId = useId();
  const { field, fieldState } = useController({
    name: 'isSpeechEnabled' as FieldPath<TFieldValues & SpeechFields>,
    control: props.control,
  });
  const { field: voiceField } = useController({
    name: 'voice' as FieldPath<TFieldValues & SpeechFields>,
    control: props.control,
  });
  const { field: speechOnlyField } = useController({
    name: 'speechOnly' as FieldPath<TFieldValues & SpeechFields>,
    control: props.control,
  });

  const isEnabled = field.value === true;

  return (
    <div className="flex flex-wrap items-center gap-10">
      <Switch
        checked={isEnabled}
        onCheckedChange={(checked) => {
          field.onChange(checked);
          props.onCheckedChange?.(checked);
        }}
        aria-label={t('heading')}
        aria-invalid={fieldState.invalid}
      />

      {isEnabled && props.voices.length > 0 && (
        <div className="flex flex-col gap-2">
          <label htmlFor={voiceSelectId} className="leading-none font-medium w-fit">
            {t('voice-label')}
          </label>
          <div className="flex flex-wrap items-center gap-10">
            <div className="flex items-center gap-2">
              <Select
                value={voiceField.value || undefined}
                onValueChange={(value) => {
                  voiceField.onChange(value);
                  props.onVoiceChange?.(value);
                }}
              >
                <SelectTrigger
                  id={voiceSelectId}
                  data-testid="speech-voice-select"
                  className="text-base"
                >
                  <SelectValue placeholder={t('voice-placeholder')} />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectGroup>
                    {props.voices.map((voice) => (
                      <SelectItem key={voice.name} value={voice.name} className="text-base">
                        {voice.displayName}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <SpeechVoicePreviewButton voice={voiceField.value} />
            </div>

            <div className="flex items-center gap-2">
              <Switch
                checked={speechOnlyField.value === true}
                onCheckedChange={(checked) => {
                  speechOnlyField.onChange(checked);
                  props.onSpeechOnlyChange?.(checked);
                }}
                id={speechOnlySwitchId}
                data-testid="speech-only-switch"
              />
              <label htmlFor={speechOnlySwitchId} className="leading-none">
                {t('speech-only-label')}
              </label>
              <InfoTooltip tooltip={t('speech-only-tooltip')} ariaLabel={t('speech-only-label')} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
