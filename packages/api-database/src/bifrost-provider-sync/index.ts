import {
  BifrostProviderSyncError,
  type BifrostProviderSyncOptions,
  deleteStaleManagedProviders,
  ensureBifrostVirtualKeyProviderAccess,
  syncBifrostProvider,
} from '@ais-chat/bifrost';

import { dbGetAllProviderKeysWithModels, type LlmProviderKeyWithModels } from '../functions';
import { buildBifrostProviderConfigs } from './provider-config-builder';

/**
 * Mirrors API DB model/provider configuration into Bifrost.
 *
 * Deleted models are intentionally ignored: they remain in the DB for history/admin
 * visibility but should not be synced to Bifrost.
 */
export async function syncBifrostProviders(
  providerKeys: LlmProviderKeyWithModels[],
  options: BifrostProviderSyncOptions,
): Promise<void> {
  const { bifrostAdminUrl, bifrostAdminUsername, bifrostAdminPassword, logger } = options;
  if (!bifrostAdminUrl) {
    logger?.info?.('Bifrost provider sync skipped because BIFROST_ADMIN_URL is not configured');
    return;
  }

  const providerConfigs = buildBifrostProviderConfigs(providerKeys, logger);

  const failedProviders: string[] = [];

  for (const providerConfig of providerConfigs) {
    try {
      await syncBifrostProvider({
        bifrostAdminUrl,
        bifrostAdminUsername,
        bifrostAdminPassword,
        providerConfig,
        logger,
      });
    } catch (error) {
      failedProviders.push(providerConfig.provider);
      logger?.error?.('Error syncing Bifrost provider', undefined, {
        provider: providerConfig.provider,
        ...(error instanceof BifrostProviderSyncError ? { status: error.status } : {}),
      });
    }
  }

  if (failedProviders.length > 0) {
    logger?.error?.('Error syncing Bifrost providers', undefined, {
      providers: failedProviders,
    });
    throw new BifrostProviderSyncError();
  }

  await deleteStaleManagedProviders(providerConfigs, { ...options, bifrostAdminUrl });

  await ensureBifrostVirtualKeyProviderAccess({
    bifrostAdminUrl,
    bifrostAdminUsername,
    bifrostAdminPassword,
    providerConfigs,
    logger,
  });
}

export async function syncAllBifrostProviders(options: BifrostProviderSyncOptions): Promise<void> {
  await syncBifrostProviders(await dbGetAllProviderKeysWithModels(), options);
}

export { buildBifrostProviderConfigs } from './provider-config-builder';
