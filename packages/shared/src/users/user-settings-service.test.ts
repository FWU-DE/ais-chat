import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@shared/db/functions/user-settings', () => ({
  dbGetUserSettings: vi.fn(),
  dbUpsertUserSettings: vi.fn(),
}));

import { dbGetUserSettings, dbUpsertUserSettings } from '@shared/db/functions/user-settings';
import {
  type FederalStateFeatureToggles,
  PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT,
  type UserSettings,
  userSettingsSchema,
} from '@shared/db/schema';
import { ForbiddenError } from '@shared/error';

import {
  getPersonalContext,
  getPersonalContextForChat,
  getUserSettings,
  updateUserSettings,
} from './user-settings-service';

const userId = 'user-1';

const featureToggles = (isPersonalContextEnabled?: boolean): FederalStateFeatureToggles => ({
  isStudentAccessEnabled: true,
  isCharacterEnabled: true,
  isSharedChatEnabled: true,
  isCustomGptEnabled: true,
  isShareTemplateWithSchoolEnabled: true,
  isPersonalContextEnabled,
});

function mockStoredSettings(settings: UserSettings | undefined) {
  vi.mocked(dbGetUserSettings).mockResolvedValue(
    settings === undefined ? undefined : { userId, settings, updatedAt: new Date() },
  );
}

function mockUpsertReturns(settings: UserSettings) {
  vi.mocked(dbUpsertUserSettings).mockResolvedValue({ userId, settings, updatedAt: new Date() });
}

describe('user-settings-service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('getUserSettings', () => {
    it('returns all user settings including the personal context', async () => {
      const settings: UserSettings = {
        defaultSpeechVoice: 'voice-1',
        personalContext: { isEnabled: true, content: 'Ich unterrichte Mathe.' },
      };
      mockStoredSettings(settings);

      await expect(getUserSettings({ userId })).resolves.toEqual(settings);
    });
  });

  describe('getPersonalContext', () => {
    it('returns a disabled, empty personal context when no settings are stored', async () => {
      mockStoredSettings(undefined);

      await expect(getPersonalContext({ userId })).resolves.toEqual({
        isEnabled: false,
        content: '',
      });
    });

    it('returns a disabled, empty personal context when only other settings are stored', async () => {
      mockStoredSettings({ defaultSpeechVoice: 'voice-1' });

      await expect(getPersonalContext({ userId })).resolves.toEqual({
        isEnabled: false,
        content: '',
      });
    });

    it('returns the stored personal context', async () => {
      mockStoredSettings({ personalContext: { isEnabled: false, content: 'Klasse 8' } });

      await expect(getPersonalContext({ userId })).resolves.toEqual({
        isEnabled: false,
        content: 'Klasse 8',
      });
    });
  });

  describe('getPersonalContextForChat', () => {
    it('returns the trimmed text when the feature toggle and the context toggle are on', async () => {
      mockStoredSettings({
        personalContext: { isEnabled: true, content: '  Ich unterrichte Mathe.\n' },
      });

      await expect(
        getPersonalContextForChat({ userId, featureToggles: featureToggles(true) }),
      ).resolves.toBe('Ich unterrichte Mathe.');
    });

    it.each([undefined, false])(
      'returns undefined without reading the settings when the feature toggle is %s',
      async (isPersonalContextEnabled) => {
        mockStoredSettings({ personalContext: { isEnabled: true, content: 'Text' } });

        await expect(
          getPersonalContextForChat({
            userId,
            featureToggles: featureToggles(isPersonalContextEnabled),
          }),
        ).resolves.toBeUndefined();
        expect(dbGetUserSettings).not.toHaveBeenCalled();
      },
    );

    it('returns undefined when the context toggle is off, even with stored text', async () => {
      mockStoredSettings({ personalContext: { isEnabled: false, content: 'Text' } });

      await expect(
        getPersonalContextForChat({ userId, featureToggles: featureToggles(true) }),
      ).resolves.toBeUndefined();
    });

    it.each(['', '   \n\t '])('returns undefined for blank text %j', async (content) => {
      mockStoredSettings({ personalContext: { isEnabled: true, content } });

      await expect(
        getPersonalContextForChat({ userId, featureToggles: featureToggles(true) }),
      ).resolves.toBeUndefined();
    });

    it('returns undefined when no personal context is stored', async () => {
      mockStoredSettings(undefined);

      await expect(
        getPersonalContextForChat({ userId, featureToggles: featureToggles(true) }),
      ).resolves.toBeUndefined();
    });
  });

  describe('updateUserSettings', () => {
    it('writes the personal context together with the other settings and returns all settings', async () => {
      const settings: UserSettings = {
        defaultSpeechVoice: 'voice-1',
        defaultIsSpeechOnly: true,
        personalContext: { isEnabled: true, content: 'Ich unterrichte Englisch.' },
      };
      mockUpsertReturns(settings);

      const result = await updateUserSettings({
        userId,
        featureToggles: featureToggles(true),
        settings,
      });

      expect(dbUpsertUserSettings).toHaveBeenCalledWith({ userId, settings });
      expect(result).toEqual(settings);
    });

    it.each([undefined, false])(
      'rejects a personal context when the feature toggle is %s',
      async (isPersonalContextEnabled) => {
        await expect(
          updateUserSettings({
            userId,
            featureToggles: featureToggles(isPersonalContextEnabled),
            settings: {
              defaultSpeechVoice: 'voice-1',
              personalContext: { isEnabled: true, content: 'Text' },
            },
          }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        expect(dbUpsertUserSettings).not.toHaveBeenCalled();
      },
    );

    it('saves the other settings without a personal context when the feature toggle is off', async () => {
      const settings: UserSettings = { defaultSpeechVoice: 'voice-2', defaultIsSpeechOnly: false };
      mockUpsertReturns({
        ...settings,
        personalContext: { isEnabled: true, content: 'stored' },
      });

      const result = await updateUserSettings({
        userId,
        featureToggles: featureToggles(false),
        settings,
      });

      expect(dbUpsertUserSettings).toHaveBeenCalledWith({ userId, settings });
      expect(result.personalContext).toEqual({ isEnabled: true, content: 'stored' });
    });

    it('throws when the settings could not be saved', async () => {
      vi.mocked(dbUpsertUserSettings).mockResolvedValue(undefined);

      await expect(
        updateUserSettings({
          userId,
          featureToggles: featureToggles(true),
          settings: { personalContext: { isEnabled: false, content: '' } },
        }),
      ).rejects.toThrow('Failed to upsert user settings');
    });
  });

  describe('userSettingsSchema', () => {
    it('accepts a personal context with exactly the maximum length', () => {
      const content = 'a'.repeat(PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT);

      expect(
        userSettingsSchema.safeParse({ personalContext: { isEnabled: true, content } }).success,
      ).toBe(true);
    });

    it('rejects a personal context longer than the maximum length', () => {
      const content = 'a'.repeat(PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT + 1);

      expect(
        userSettingsSchema.safeParse({ personalContext: { isEnabled: true, content } }).success,
      ).toBe(false);
    });

    it('rejects a personal context without both keys', () => {
      expect(userSettingsSchema.safeParse({ personalContext: { content: 'Text' } }).success).toBe(
        false,
      );
    });
  });
});
