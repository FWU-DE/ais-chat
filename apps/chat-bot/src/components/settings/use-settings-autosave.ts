'use client';

import type { UserSettings } from '@shared/db/schema';
import React from 'react';

import { updateUserSettingsAction } from '@/app/(authed)/(chat-bot)/actions';
import { useFormAutosave } from '@/hooks/use-form-autosave';
import { deepEqual } from '@/utils/object';

/**
 * Keeps the draft of all user settings and saves it automatically, like the entity edit forms.
 * The draft lives in the dialog so it survives switching sections and is flushed on close.
 */
export function useSettingsAutosave({
  initialSettings,
  onSaved,
}: {
  initialSettings: UserSettings;
  onSaved: (settings: UserSettings) => void;
}) {
  const [settings, setSettingsState] = React.useState<UserSettings>(initialSettings);
  const [savedSettings, setSavedSettings] = React.useState<UserSettings>(initialSettings);
  // The latest draft, readable synchronously, e.g. right after a switch changed.
  const settingsRef = React.useRef(initialSettings);
  const isDirty = !deepEqual(settings, savedSettings);

  const { isSaving, hasSaveError, flushAutoSave } = useFormAutosave<UserSettings>({
    initialValues: initialSettings,
    isDirty,
    getValues: () => settingsRef.current,
    reset: setSavedSettings,
    saveValues: async (values) => {
      const result = await updateUserSettingsAction({ settings: values });
      if (result.success) {
        onSaved(result.value);
      }
      return result.success;
    },
  });

  const setSettings = React.useCallback((nextSettings: UserSettings) => {
    settingsRef.current = nextSettings;
    setSettingsState(nextSettings);
  }, []);

  const save = React.useCallback(
    (nextSettings: UserSettings) => {
      setSettings(nextSettings);
      void flushAutoSave();
    },
    [flushAutoSave, setSettings],
  );

  const getSettings = React.useCallback(() => settingsRef.current, []);

  const resetTo = React.useCallback(
    (nextSettings: UserSettings) => {
      setSettings(nextSettings);
      setSavedSettings(nextSettings);
    },
    [setSettings],
  );

  return {
    settings,
    getSettings,
    setSettings,
    save,
    resetTo,
    flushAutoSave,
    isDirty,
    isSaving,
    // An error of an earlier save is no longer relevant once nothing is unsaved.
    hasSaveError: hasSaveError && isDirty,
  };
}
