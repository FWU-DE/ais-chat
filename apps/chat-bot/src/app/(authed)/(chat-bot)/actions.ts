'use server';

import { runServerAction } from '@shared/actions/run-server-action';
import deleteConversation, {
  getConversation,
  updateConversationTitle,
} from '@shared/conversation/conversation-service';
import { dbGetRelatedFiles } from '@shared/db/functions/files';
import { dbUpdateUserTermsVersion } from '@shared/db/functions/user';
import { personalContextSchema, UserSettings, userSettingsSchema } from '@shared/db/schema';
import { ForbiddenError } from '@shared/error';
import { trackInfoBannerView } from '@shared/info-banners/info-banner-service';
import { generatePersonalContext } from '@shared/personal-context/personal-context-generation-service';
import { getRemainingTokenVolumePercentageByUser } from '@shared/users/user-budget-service';
import { updateUserSettings } from '@shared/users/user-settings-service';

import { requireAuth } from '@/auth/requireAuth';
import { userHasCompletedTraining } from '@/auth/utils';
import { VERSION } from '@/components/modals/const';
import { GENERATE_PERSONAL_CONTEXT_ACTION_NAME } from '@/server-action-names';
import { checkProductAccess } from '@/utils/vidis/access';
import { findFederalStateNameById } from '@/utils/vidis/const';

export async function deleteConversationAction({ conversationId }: { conversationId: string }) {
  const { user } = await requireAuth();

  return runServerAction(
    'deleteConversationAction',
    deleteConversation,
  )({
    conversationId,
    userId: user.id,
  });
}

/** Triggered by the user if they want to update the name of a conversation */
export async function updateConversationTitleAction({
  conversationId,
  name,
}: {
  conversationId: string;
  name: string;
}) {
  const { user } = await requireAuth();

  return runServerAction(
    'updateConversationTitleAction',
    updateConversationTitle,
  )({
    conversationId,
    name,
    userId: user.id,
  });
}

export async function setUserAcceptConditions() {
  const { user } = await requireAuth();
  return runServerAction('setUserAcceptConditions', async () => {
    const updated = await dbUpdateUserTermsVersion({
      userId: user.id,
      versionAcceptedConditions: VERSION,
    });
    return updated?.versionAcceptedConditions === VERSION;
  })();
}

export async function refetchFileMapping(conversationId: string) {
  const { user } = await requireAuth();
  return runServerAction('refetchFileMapping', async () => {
    // Verify the user owns this conversation before returning file data
    await getConversation({ conversationId, userId: user.id });
    return dbGetRelatedFiles(conversationId);
  })();
}

export async function trackInfoBannerViewAction(infoBannerId: string) {
  const { user } = await requireAuth();

  return runServerAction(
    'trackInfoBannerViewAction',
    trackInfoBannerView,
  )({
    infoBannerId,
    userId: user.id,
  });
}

export async function updateUserSettingsAction({ settings }: { settings: UserSettings }) {
  const { user, federalState } = await requireAuth();

  return runServerAction('updateUserSettingsAction', async () => {
    const parsedSettings = userSettingsSchema.parse(settings);
    return updateUserSettings({
      userId: user.id,
      featureToggles: federalState.featureToggles,
      settings: parsedSettings,
    });
  })();
}

/**
 * Generates a suggestion for the personal context. Only returns the suggestion; the client
 * saves it like a manual edit, so a closed dialog never stores a result.
 * The parameter is named `content` so that the Sentry scrubber redacts it.
 */
export async function generatePersonalContextAction({ content }: { content: string }) {
  const [{ user, federalState }, hasCompletedTraining] = await Promise.all([
    requireAuth(),
    userHasCompletedTraining(),
  ]);

  return runServerAction(GENERATE_PERSONAL_CONTEXT_ACTION_NAME, async () => {
    const productAccess = checkProductAccess({ ...user, federalState, hasCompletedTraining });
    if (!productAccess.hasAccess) {
      throw new ForbiddenError(productAccess.errorType);
    }
    const parsedContent = personalContextSchema.shape.content.parse(content);
    return generatePersonalContext({
      user: {
        id: user.id,
        userRole: user.userRole,
        federalState,
        federalStateName: findFederalStateNameById(federalState.id),
      },
      currentContent: parsedContent,
    });
  })();
}

export async function getTokenVolumeAction() {
  const { user, federalState } = await requireAuth();

  return runServerAction(
    'getTokenVolumeAction',
    getRemainingTokenVolumePercentageByUser,
  )({ user, federalState });
}
