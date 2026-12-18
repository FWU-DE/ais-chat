'use client';

import type { LlmModel } from '@ais-chat/api-database';
import { getTextModels } from '@shared/llm-models/llm-model-utils';
import { Label } from '@ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui/components/select';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

type CustomChatModelSelectProps = {
  models: LlmModel[];
  selectedModelId: string | undefined;
  onValueChange: (value: string) => void;
  disabled?: boolean;
};

export function CustomChatModelSelect({
  models,
  selectedModelId,
  onValueChange,
  disabled,
}: CustomChatModelSelectProps) {
  const t = useTranslations('custom-chat.model');
  const selectId = useId();

  if (!selectedModelId) {
    return <p>{t('no-models')}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={selectId} className="text-sm font-medium">
        {t('label')}
      </Label>
      <div>
        <Select defaultValue={selectedModelId} onValueChange={onValueChange} disabled={disabled}>
          <SelectTrigger id={selectId} data-testid="model-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start">
            {getTextModels(models).map((model) => (
              <SelectItem key={model.id} value={model.id}>
                {model.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
