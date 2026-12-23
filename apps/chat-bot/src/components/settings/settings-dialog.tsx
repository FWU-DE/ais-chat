'use client';

import { GearSixIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@ui/components/dialog';
import { DropdownMenuItem } from '@ui/components/dropdown-menu';
import { useTranslations } from 'next-intl';
import React from 'react';

import { useToast } from '@/components/common/toast';
import { CustomChatFormState } from '@/components/custom-chat/custom-chat-form-state';
import { useUserSettings } from '@/components/providers/user-settings-provider';

import { GeneralSettingsSection } from './general-settings-section';
import { useSettingsAutosave } from './use-settings-autosave';

export function SettingsDialog({
  userId,
  open,
  onOpenChange,
  restoreFocusRef,
}: {
  userId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restoreFocusRef?: React.RefObject<HTMLElement | null>;
}) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const toast = useToast();
  const { settings, setSettings, speechVoices } = useUserSettings();

  const [wasOpen, setWasOpen] = React.useState(open);

  const settingsAutosave = useSettingsAutosave({
    initialSettings: settings,
    onSaved: setSettings,
  });

  if (open !== wasOpen) {
    setWasOpen(open);
    // A running save still holds the latest draft, which the provider doesn't know yet.
    if (open && !settingsAutosave.isSaving) {
      settingsAutosave.resetTo(settings);
    }
  }

  async function handleOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen);
    if (nextOpen) {
      return;
    }

    const isSaved = await settingsAutosave.flushAutoSave();
    if (!isSaved) {
      toast.error(t('toasts.save-error'));
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => void handleOpenChange(nextOpen)}>
      {open && (
        <DialogContent
          className="max-w-[min(42rem,calc(100%-2rem))]"
          // Opened programmatically, so Radix has no trigger to restore focus to.
          onCloseAutoFocus={(event) => {
            if (!restoreFocusRef?.current) return;
            event.preventDefault();
            restoreFocusRef.current.focus();
          }}
        >
          <DialogHeader className="flex-row items-center justify-between">
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription className="sr-only">{t('title')}</DialogDescription>
            <div aria-live="polite">
              <CustomChatFormState
                isDirty={settingsAutosave.isDirty}
                isSubmitting={settingsAutosave.isSaving}
                hasSaveError={settingsAutosave.hasSaveError}
              />
            </div>
          </DialogHeader>
          <GeneralSettingsSection
            userId={userId}
            settings={settingsAutosave.settings}
            speechVoices={speechVoices}
            onChange={settingsAutosave.save}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button">{tCommon('close')}</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}

export function SettingsMenuItem({ onSelect }: { onSelect: () => void }) {
  const t = useTranslations('settings');

  return (
    <DropdownMenuItem key="profile-menu-settings" onSelect={onSelect} className="text-primary">
      <GearSixIcon />
      {t('menu-label')}
    </DropdownMenuItem>
  );
}
