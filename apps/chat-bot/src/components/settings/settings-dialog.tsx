'use client';

import { GearSixIcon } from '@phosphor-icons/react';
import {
  DEFAULT_PERSONAL_CONTEXT,
  type PersonalContext,
  type UserSettings,
} from '@shared/db/schema';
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
import { PersonalContextSection } from './personal-context-section';
import { SettingsNavigation, type SettingsSection } from './settings-navigation';
import { usePersonalContextGeneration } from './use-personal-context-generation';
import { useSettingsAutosave } from './use-settings-autosave';

// The draft only contains the stored settings. The empty personal context default is display-only
// and is added to the draft once the teacher changes it, so saving another setting never writes
// the default over a stored personal context, e.g. when loading the settings failed. Without the
// feature toggle the personal context is not sent, because the server rejects it.
function getDraftSettings(
  settings: UserSettings,
  isPersonalContextAvailable: boolean,
): UserSettings {
  if (isPersonalContextAvailable) {
    return settings;
  }
  const otherSettings = { ...settings };
  delete otherSettings.personalContext;
  return otherSettings;
}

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
  const {
    settings,
    setSettings,
    speechVoices,
    isPersonalContextEnabled: isPersonalContextAvailable,
  } = useUserSettings();

  const [wasOpen, setWasOpen] = React.useState(open);
  const [activeSection, setActiveSection] = React.useState<SettingsSection>('general');
  const activeNavigationItemRef = React.useRef<HTMLButtonElement>(null);

  // Increases with every open, close and unmount, so a generation can tell if its dialog is still open.
  const dialogSessionRef = React.useRef(0);
  React.useEffect(() => {
    const dialogSession = dialogSessionRef;
    return () => {
      dialogSession.current += 1;
    };
  }, []);

  const settingsAutosave = useSettingsAutosave({
    initialSettings: getDraftSettings(settings, isPersonalContextAvailable),
    onSaved: setSettings,
  });
  const personalContext = settingsAutosave.settings.personalContext ?? DEFAULT_PERSONAL_CONTEXT;
  const generation = usePersonalContextGeneration({
    dialogSessionRef,
    getCurrentContent: () => getPersonalContext().content,
    onGenerated: (content) => savePersonalContext({ ...getPersonalContext(), content }),
  });

  if (open !== wasOpen) {
    setWasOpen(open);
    generation.setIsGenerating(false);
    if (open) {
      setActiveSection('general');
      // A running save still holds the latest draft, which the provider doesn't know yet.
      if (!settingsAutosave.isSaving) {
        settingsAutosave.resetTo(getDraftSettings(settings, isPersonalContextAvailable));
      }
    }
  }

  function getPersonalContext() {
    return settingsAutosave.getSettings().personalContext ?? DEFAULT_PERSONAL_CONTEXT;
  }

  function setPersonalContext(nextPersonalContext: PersonalContext) {
    settingsAutosave.setSettings({
      ...settingsAutosave.getSettings(),
      personalContext: nextPersonalContext,
    });
  }

  function savePersonalContext(nextPersonalContext: PersonalContext) {
    const currentSettings = settingsAutosave.getSettings();
    if (
      currentSettings.personalContext === undefined &&
      !nextPersonalContext.isEnabled &&
      nextPersonalContext.content === ''
    ) {
      return;
    }
    settingsAutosave.save({
      ...currentSettings,
      personalContext: nextPersonalContext,
    });
  }

  async function handleOpenChange(nextOpen: boolean) {
    dialogSessionRef.current += 1;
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
          className={
            isPersonalContextAvailable
              ? // Fixed height, sized for the personal context, so switching sections doesn't resize it.
                'max-w-[min(64rem,calc(100%-2rem))] h-[min(48rem,85vh)]'
              : 'max-w-[min(42rem,calc(100%-2rem))]'
          }
          // Start on the active navigation entry instead of the first focusable element, which is
          // the save status in the header.
          onOpenAutoFocus={(event) => {
            if (!activeNavigationItemRef.current) return;
            event.preventDefault();
            activeNavigationItemRef.current.focus();
          }}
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
          <SettingsDialogBody
            isPersonalContextAvailable={isPersonalContextAvailable}
            activeSection={activeSection}
            onSectionChange={setActiveSection}
            activeNavigationItemRef={activeNavigationItemRef}
            general={
              <GeneralSettingsSection
                userId={userId}
                settings={settingsAutosave.settings}
                speechVoices={speechVoices}
                onChange={settingsAutosave.save}
              />
            }
            personalContext={
              <PersonalContextSection
                personalContext={personalContext}
                onChange={setPersonalContext}
                onSave={savePersonalContext}
                isGenerating={generation.isGenerating}
                onGenerate={() => void generation.generate()}
              />
            }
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

function SettingsDialogBody({
  isPersonalContextAvailable,
  activeSection,
  onSectionChange,
  activeNavigationItemRef,
  general,
  personalContext,
}: {
  isPersonalContextAvailable: boolean;
  activeSection: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  activeNavigationItemRef: React.Ref<HTMLButtonElement>;
  general: React.ReactNode;
  personalContext: React.ReactNode;
}) {
  if (!isPersonalContextAvailable) {
    return general;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 sm:flex-row sm:gap-8">
      <SettingsNavigation
        activeSection={activeSection}
        onSectionChange={onSectionChange}
        activeItemRef={activeNavigationItemRef}
      />
      <div className="min-w-0 flex-1 overflow-y-auto">
        {activeSection === 'general' ? general : personalContext}
      </div>
    </div>
  );
}

export function SettingsMenuItem({ onSelect }: { onSelect: () => void }) {
  const t = useTranslations('settings');

  return (
    <DropdownMenuItem
      key="profile-menu-settings"
      onSelect={onSelect}
      className="cursor-pointer text-primary"
    >
      <GearSixIcon />
      {t('menu-label')}
    </DropdownMenuItem>
  );
}
