import { SidebarProvider } from '@ais-chat/ui/components/sidebar';
import { dbGetLlmModelsByFederalStateId } from '@shared/db/functions/llm-model';
import type { FederalStateId } from '@shared/federal-states/federal-state-names';
import { getFederalStateById } from '@shared/federal-states/federal-state-service';
import { getActiveBannersForUser } from '@shared/info-banners/info-banner-service';
import {
  getDefaultModelNameByFederalStateId,
  getSpeechModelVoices,
} from '@shared/llm-models/llm-model-service';
import { logError } from '@shared/logging';
import { getBudgetRenewal } from '@shared/users/user-budget-renewal';
import { getUserSettings } from '@shared/users/user-settings-service';
import { getTranslations } from 'next-intl/server';
import React from 'react';

import SessionWatcher from '@/auth/SessionWatcher';
import { getUser, userHasCompletedTraining } from '@/auth/utils';
import { ApplicationLayout } from '@/components/layout/application-layout';
import { federalStateDisclaimers, VERSION } from '@/components/modals/const';
import ProductAccessModal from '@/components/modals/product-access';
import TermsConditionsModal from '@/components/modals/terms-conditions-initial';
import AppSidebar from '@/components/navigation/sidebar/app-sidebar';
import { FederalStateProvider } from '@/components/providers/federal-state-provider';
import { LlmModelsProvider } from '@/components/providers/llm-model-provider';
import { UserSettingsProvider } from '@/components/providers/user-settings-provider';
import { checkProductAccess } from '@/utils/vidis/access';

import { setUserAcceptConditions } from './actions';

export const dynamic = 'force-dynamic';

export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('errors');
  const user = await getUser();
  if (!user.federalState.hasApiKeyAssigned) throw new Error(t('no-api-key'));

  const [federalState, models, hasCompletedTraining, activeBanners, settings, speechVoices] =
    await Promise.all([
      // These are required for the app to work -> if any of these fail, we show a generic error blocking UI
      getFederalStateById(user.federalState.id),
      dbGetLlmModelsByFederalStateId({ federalStateId: user.federalState.id }),
      userHasCompletedTraining(),
      // These are optional -> if any of these fail, we log the error and continue with default values
      getActiveBannersForUser({
        federalStateId: user.federalState.id,
        userId: user.id,
      }).catch((error: unknown) => {
        logError('Failed to load active info banners', error);
        return [];
      }),
      getUserSettings({ userId: user.id }).catch((error: unknown) => {
        logError('Failed to load user settings', error);
        return undefined;
      }),
      user.federalState.featureToggles.isSpeechModelEnabled === true
        ? getSpeechModelVoices().catch((error: unknown) => {
            logError('Failed to load speech model voices', error);
            return [];
          })
        : Promise.resolve([]),
    ]);

  const productAccess = checkProductAccess({ ...user, hasCompletedTraining });
  const defaultModelName = await getDefaultModelNameByFederalStateId(user.federalState.id, models);
  const userAndContext = {
    ...user,
    userRole: user.userRole,
    federalState,
  };
  const federalStateDisclaimer =
    federalStateDisclaimers[(user.federalStateId ?? user.federalState.id) as FederalStateId];
  const userMustAccept =
    federalStateDisclaimer !== undefined &&
    (user.versionAcceptedConditions === null || user.versionAcceptedConditions < VERSION);

  return (
    <SessionWatcher redirectTo="/api/auth/logout-callback">
      <FederalStateProvider federalState={federalState}>
        <UserSettingsProvider
          settings={settings ?? {}}
          speechVoices={speechVoices}
          isPersonalContextEnabled={
            user.federalState.featureToggles.isPersonalContextEnabled === true
          }
        >
          <SidebarProvider className="min-h-0">
            <LlmModelsProvider
              models={models}
              initialModelName={user.lastUsedModel ?? defaultModelName}
              defaultModelName={defaultModelName}
            >
              <AppSidebar user={user} federalState={federalState} />
              <ApplicationLayout
                userAndContext={userAndContext}
                infoBanners={activeBanners}
                daysUntilRenewal={getBudgetRenewal().daysUntilRenewal}
              >
                {children}
              </ApplicationLayout>
            </LlmModelsProvider>
          </SidebarProvider>
        </UserSettingsProvider>
        {!productAccess.hasAccess && (
          <ProductAccessModal modalTitle="Nutzung nicht möglich">
            {productAccess.errorMessage}
          </ProductAccessModal>
        )}
        {userMustAccept ? (
          <TermsConditionsModal
            handleAccept={setUserAcceptConditions}
            disclaimerConfig={federalStateDisclaimer}
          ></TermsConditionsModal>
        ) : null}
      </FederalStateProvider>
    </SessionWatcher>
  );
}
