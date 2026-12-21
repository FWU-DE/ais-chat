import { dbGetUserSettings, dbUpsertUserSettings } from '@shared/db/functions/user-settings';
import {
  DEFAULT_PERSONAL_CONTEXT,
  type FederalStateFeatureToggles,
  type UserSettings,
} from '@shared/db/schema';
import { ForbiddenError } from '@shared/error';

export async function getUserSettings({ userId }: { userId: string }) {
  const userSettings = await dbGetUserSettings({ userId });
  return userSettings?.settings;
}

/**
 * Saves the given user settings and returns all user settings. Top-level keys that are not
 * given are kept.
 */
export async function updateUserSettings({
  userId,
  featureToggles,
  settings,
}: {
  userId: string;
  featureToggles: FederalStateFeatureToggles;
  settings: UserSettings;
}) {
  if (settings.personalContext !== undefined && featureToggles.isPersonalContextEnabled !== true) {
    throw new ForbiddenError('Personal context is not enabled for this federal state');
  }
  const updatedSettings = await dbUpsertUserSettings({ userId, settings });
  if (!updatedSettings) {
    throw new Error(`Failed to upsert user settings for user ${userId}`);
  }
  return updatedSettings.settings;
}

export async function getPersonalContext({ userId }: { userId: string }) {
  const settings = await getUserSettings({ userId });
  return settings?.personalContext ?? DEFAULT_PERSONAL_CONTEXT;
}

/**
 * Returns the personal context text to use in a general chat, or `undefined` if it must not be
 * used: feature toggle off, context toggle off or no text.
 */
export async function getPersonalContextForChat({
  userId,
  featureToggles,
}: {
  userId: string;
  featureToggles: FederalStateFeatureToggles;
}) {
  if (featureToggles.isPersonalContextEnabled !== true) {
    return undefined;
  }
  const personalContext = await getPersonalContext({ userId });
  const content = personalContext.content.trim();
  return personalContext.isEnabled && content.length > 0 ? content : undefined;
}
