'use client';

import type { LlmModel } from '@ais-chat/api-database';
import { Separator } from '@ui/components/separator';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import React, { startTransition } from 'react';

import { useCustomPathname } from '@/hooks/use-custom-pathname';
import { navigateWithoutRefresh } from '@/utils/navigation/router';

import { GreenLeafIcon } from '../icons/green-leaf-icon';
import { HeaderMainMenuItem } from '../layout/header-main-menu-item';
import { HeaderMenuItem } from '../layout/header-menu-item';
import { NewBadge } from './new-badge';

type ModelSelectProps = {
  models: LlmModel[];
  selectedModel: LlmModel | undefined;
  onModelChange: (model: LlmModel) => void;
  modelType: 'text' | 'image';
  label: string;
  noModelsLabel: string;
  enableUrlParams?: boolean;
};

export default function ModelSelect({
  models,
  selectedModel,
  onModelChange,
  modelType,
  label,
  noModelsLabel,
  enableUrlParams = false,
}: ModelSelectProps) {
  const pathname = useCustomPathname();
  const searchParams = useSearchParams();
  const tCommon = useTranslations('common');

  async function handleSelectModel(model: LlmModel) {
    startTransition(async () => {
      setOptimisticModelId(model.name);
    });
    onModelChange(model);

    // Only update URL params for chat models, not image generation.
    // Use replaceState to update the URL without triggering a full navigation,
    // which would remount client components and lose chat state (input, messages).
    if (enableUrlParams) {
      const newSearchParams = new URLSearchParams(searchParams);
      newSearchParams.set('model', model.name);
      navigateWithoutRefresh(`${pathname}?${newSearchParams.toString()}`);
    }
  }

  const [optimisticModelId, setOptimisticModelId] = React.useOptimistic(selectedModel?.name);

  const currentSelectedModel =
    models.find((model) => model.name === optimisticModelId) || selectedModel;
  const isGreen =
    currentSelectedModel && modelType === 'text' && isGreenModel({ model: currentSelectedModel });
  const isNew = currentSelectedModel?.isNew ?? false;
  const selectableModels = models
    .filter((m) => m.priceMetadata.type === modelType)
    .filter((m) => m.id !== currentSelectedModel?.id);

  return (
    <>
      <HeaderMainMenuItem
        caption={label}
        triggerLabel={currentSelectedModel?.displayName ?? noModelsLabel}
        triggerAriaLabel={tCommon(
          modelType === 'text' ? 'language-model-selection' : 'image-model-selection',
        )}
        isDropdownEnabled={selectableModels.length > 0}
        mainMenuItemTestId={`main-menu-item-${modelType}-model-dropdown`}
        selectedMenuItemTestId={`main-menu-item-${modelType}-model-selected`}
        isNew={isNew}
        isGreen={isGreen}
      >
        {selectableModels.map((model) => {
          return (
            <React.Fragment key={model.id}>
              <HeaderMenuItem
                data-testid={`menu-item-${model.displayName}`}
                onClick={() => {
                  handleSelectModel(model);
                }}
              >
                <ModelSpan model={model} modelType={modelType} />
              </HeaderMenuItem>
              <Separator className="mx-2 border-b-0 last:hidden" />
            </React.Fragment>
          );
        })}
      </HeaderMainMenuItem>
    </>
  );
}

function isGreenModel({ model }: { model: LlmModel }) {
  return (
    model.priceMetadata.type === 'text' &&
    model.priceMetadata.promptTokenPriceInCentPer1MillionTokens < 15
  );
}

function ModelSpan({ model, modelType }: { model: LlmModel; modelType: 'text' | 'image' }) {
  return (
    <div className="flex flex-col">
      <div className="flex gap-2 items-center">
        <span>{model.displayName}</span>
        {modelType === 'text' && isGreenModel({ model }) && <GreenLeafIcon />}
        {model.isNew && <NewBadge />}
      </div>
      {model.description && (
        <span className="text-sm hover:text-text-secondary">{model.description}</span>
      )}
    </div>
  );
}
