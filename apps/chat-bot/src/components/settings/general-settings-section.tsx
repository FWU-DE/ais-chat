'use client';

import type { SpeechVoice, UserSettings } from '@shared/db/schema';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui/components/select';
import { Separator } from '@ui/components/separator';
import { Switch } from '@ui/components/switch';
import { InfoTooltip } from '@ui/components/tooltip';
import { useTranslations } from 'next-intl';

import CopyToClipboardButton from '@/components/common/clipboard-button';
import { SpeechVoicePreviewButton } from '@/components/custom-chat/speech/speech-voice-preview-button';

export function GeneralSettingsSection({
  userId,
  settings,
  speechVoices,
  onChange,
}: {
  userId: string;
  settings: UserSettings;
  speechVoices: SpeechVoice[];
  onChange: (settings: UserSettings) => void;
}) {
  const t = useTranslations('settings');

  return (
    <div className="flex flex-col gap-6">
      {speechVoices.length > 0 && (
        <>
          <SpeechSettingsSection
            settings={settings}
            speechVoices={speechVoices}
            onChange={onChange}
          />
          <Separator />
        </>
      )}
      <div className="flex items-center justify-between gap-4">
        <span className="leading-none">{t('user-id-label')}</span>
        <CopyToClipboardButton
          text={userId}
          aria-label={t('copy-user-id')}
          title={t('copy-user-id')}
        />
      </div>
    </div>
  );
}

function SpeechSettingsSection({
  settings,
  speechVoices,
  onChange,
}: {
  settings: UserSettings;
  speechVoices: SpeechVoice[];
  onChange: (settings: UserSettings) => void;
}) {
  const t = useTranslations('settings');
  const tSpeech = useTranslations('custom-chat.speech');

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <span className="leading-none">{t('default-voice-label')}</span>
        <div className="flex items-center gap-2">
          <Select
            value={settings.defaultSpeechVoice || undefined}
            onValueChange={(value) => onChange({ ...settings, defaultSpeechVoice: value })}
          >
            <SelectTrigger
              aria-label={t('default-voice-label')}
              data-testid="settings-default-voice-select"
              className="text-base"
            >
              <SelectValue placeholder={t('voice-placeholder')} />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectGroup>
                {speechVoices.map((voice) => (
                  <SelectItem key={voice.name} value={voice.name} className="text-base">
                    {voice.displayName}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <SpeechVoicePreviewButton voice={settings.defaultSpeechVoice ?? ''} />
        </div>
      </div>
      <Separator />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="leading-none">{t('speech-only-label')}</span>
          <InfoTooltip
            tooltip={tSpeech('speech-only-tooltip')}
            ariaLabel={t('speech-only-label')}
          />
        </div>
        <Switch
          checked={settings.defaultIsSpeechOnly === true}
          onCheckedChange={(checked) => onChange({ ...settings, defaultIsSpeechOnly: checked })}
          aria-label={t('speech-only-label')}
          data-testid="settings-speech-only-switch"
        />
      </div>
    </div>
  );
}
