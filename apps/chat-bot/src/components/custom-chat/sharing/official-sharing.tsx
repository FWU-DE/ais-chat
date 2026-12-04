'use client';

import type { EntityRef } from '@shared/entities/entity-types';
import type { OfficialSharingEditorData } from '@shared/official-templates/official-template-service';
import { Checkbox } from '@ui/components/checkbox';
import { FieldLabel } from '@ui/components/field';
import { MultipleSelectDropdown } from '@ui/components/multiple-select-dropdown';
import { useTranslations } from 'next-intl';
import { useMemo, useRef, useState } from 'react';

import {
  updateOfficialSharingAction,
  updateOfficialTemplateMappingsAction,
} from '@/app/(authed)/(chat-bot)/actions/official-sharing-actions';
import { useToast } from '@/components/common/toast';
import { getFederalStateSlugById } from '@/utils/vidis/const';

export type OfficialSharing = ReturnType<typeof useOfficialSharing>;

/**
 * State of the official sharing option. `isAvailable` is false if the user lacks the permission.
 */
export function useOfficialSharing({
  entityRef,
  initialData,
}: {
  entityRef: EntityRef;
  initialData: OfficialSharingEditorData | null;
}) {
  const t = useTranslations('sharing');
  const tFederalStates = useTranslations('federal-states');
  const toast = useToast();
  const [isGlobal, setIsGlobal] = useState(initialData?.isGlobal ?? false);
  const [federalStateIds, setFederalStateIds] = useState(initialData?.federalStateIds ?? []);
  const [isPending, setIsPending] = useState(false);
  const savedFederalStateIds = useRef(initialData?.federalStateIds ?? []);
  const availableFederalStateIds = initialData?.availableFederalStateIds;

  const optionGroups = useMemo(
    () => [
      {
        options: (availableFederalStateIds ?? [])
          .map((id) => {
            const slug = getFederalStateSlugById(id);
            return { value: id, label: slug ? tFederalStates(slug) : id };
          })
          .sort((a, b) => a.label.localeCompare(b.label, 'de')),
      },
    ],
    [availableFederalStateIds, tFederalStates],
  );

  async function handleOfficialChange(checked: boolean) {
    setIsPending(true);
    setIsGlobal(checked);
    try {
      const result = await updateOfficialSharingAction({ entityRef, isGlobal: checked });
      if (result.success) {
        setFederalStateIds(result.value.federalStateIds);
        savedFederalStateIds.current = result.value.federalStateIds;
      } else {
        setIsGlobal(!checked);
        toast.error(t('official-error'));
      }
    } catch {
      setIsGlobal(!checked);
      toast.error(t('official-error'));
    } finally {
      setIsPending(false);
    }
  }

  async function saveFederalStates() {
    const selected = federalStateIds;
    const saved = savedFederalStateIds.current;
    if (selected.length === saved.length && selected.every((id) => saved.includes(id))) {
      return;
    }

    setIsPending(true);
    try {
      const result = await updateOfficialTemplateMappingsAction({
        entityRef,
        federalStateIds: selected,
      });
      if (result.success) {
        savedFederalStateIds.current = result.value.federalStateIds;
      } else {
        setFederalStateIds(saved);
        toast.error(t('official-error'));
      }
    } catch {
      setFederalStateIds(saved);
      toast.error(t('official-error'));
    } finally {
      setIsPending(false);
    }
  }

  return {
    isAvailable: initialData !== null,
    isGlobal,
    isPending,
    federalStateIds,
    setFederalStateIds,
    optionGroups,
    handleOfficialChange,
    saveFederalStates,
  };
}

export function OfficialSharingCheckbox({
  officialSharing,
  disabled,
}: {
  officialSharing: OfficialSharing;
  disabled?: boolean;
}) {
  const t = useTranslations('sharing');

  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id="official-sharing-checkbox"
        aria-label={t('official')}
        data-testid="official-sharing-checkbox"
        checked={officialSharing.isGlobal}
        disabled={disabled || officialSharing.isPending}
        onCheckedChange={(checked) => void officialSharing.handleOfficialChange(checked === true)}
      />
      <FieldLabel htmlFor="official-sharing-checkbox" size="normal" tooltip={t('official-tooltip')}>
        {t('official')}
      </FieldLabel>
    </div>
  );
}

export function OfficialFederalStatesSelect({
  officialSharing,
}: {
  officialSharing: OfficialSharing;
}) {
  const t = useTranslations('sharing');
  const tFilter = useTranslations('filter');

  return (
    <MultipleSelectDropdown
      label={t('official-federal-states-label')}
      tooltip={t('official-federal-states-tooltip')}
      value={officialSharing.federalStateIds}
      onValueChange={officialSharing.setFederalStateIds}
      onOpenChange={(open) => {
        if (!open) void officialSharing.saveFederalStates();
      }}
      optionGroups={officialSharing.optionGroups}
      placeholder={t('official-federal-states-placeholder')}
      selectedCountLabel={(count) => tFilter('selected-count', { count })}
      selectAllLabel={t('official-federal-states-select-all')}
      testId="official-federal-states-select"
      size="sm"
      disabled={officialSharing.isPending}
    />
  );
}
