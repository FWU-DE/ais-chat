'use client';

import { SpeechVoice, UserSettings } from '@shared/db/schema';
import React from 'react';

type UserSettingsContextProps = {
  settings: UserSettings;
  setSettings: (settings: UserSettings) => void;
  speechVoices: SpeechVoice[];
  /**
   * Whether the personal context is enabled for the user's federal state, as read from the session
   * at login. The server checks the same value, so the dialog never offers what the server rejects.
   */
  isPersonalContextEnabled: boolean;
};

const UserSettingsContext = React.createContext<UserSettingsContextProps | undefined>(undefined);

export function useUserSettings(): UserSettingsContextProps {
  const context = React.useContext(UserSettingsContext);
  if (!context) {
    throw new Error('useUserSettings must be used within a UserSettingsProvider');
  }
  return context;
}

export function UserSettingsProvider({
  children,
  settings: initialSettings,
  speechVoices,
  isPersonalContextEnabled,
}: {
  children: React.ReactNode;
  settings: UserSettings;
  speechVoices: SpeechVoice[];
  isPersonalContextEnabled: boolean;
}) {
  const [settings, setSettings] = React.useState<UserSettings>(initialSettings);

  return (
    <UserSettingsContext value={{ settings, setSettings, speechVoices, isPersonalContextEnabled }}>
      {children}
    </UserSettingsContext>
  );
}
