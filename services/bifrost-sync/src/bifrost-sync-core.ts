import type { SyncError } from '@ais-chat/api-database/bifrost-provider-sync/contract';
import {
  type BifrostProviderConfig,
  BifrostProviderSyncError,
  deleteStaleManagedProviders,
  ensureBifrostVirtualKeyProviderAccess,
  syncBifrostProvider,
} from '@ais-chat/api-database/bifrost-provider-sync/core';

export type BifrostTarget = { baseUrl: string; username: string; password: string };

function describeError(error: unknown): string {
  if (error instanceof BifrostProviderSyncError && error.status !== undefined) {
    return `Bifrost responded with HTTP ${error.status}`;
  }
  return 'Bifrost sync failed';
}

/**
 * Brings Bifrost to `desired` through one pod. Collects errors per provider. Stale providers are
 * deleted and virtual key access updated only if every provider succeeded, like the direct path.
 */
export async function syncAll(
  target: BifrostTarget,
  desired: BifrostProviderConfig[],
): Promise<SyncError[]> {
  // Omit the optional logger because Bifrost response bodies may contain provider keys.
  const connection = {
    bifrostAdminUrl: target.baseUrl,
    bifrostAdminUsername: target.username,
    bifrostAdminPassword: target.password,
  };
  const errors: SyncError[] = [];

  for (const providerConfig of desired) {
    try {
      await syncBifrostProvider({ ...connection, providerConfig });
    } catch (error) {
      errors.push({
        provider: providerConfig.provider,
        step: 'provider',
        message: describeError(error),
      });
    }
  }
  if (errors.length > 0) return errors;

  try {
    await deleteStaleManagedProviders(desired, connection);
  } catch (error) {
    return [{ provider: '*', step: 'delete-stale', message: describeError(error) }];
  }

  try {
    await ensureBifrostVirtualKeyProviderAccess({
      ...connection,
      providerConfigs: desired,
    });
  } catch (error) {
    return [{ provider: '*', step: 'virtual-keys', message: describeError(error) }];
  }
  return [];
}
