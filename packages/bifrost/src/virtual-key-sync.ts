import { BifrostProviderSyncError } from './error';
import type { BifrostProviderConfig, BifrostVirtualKey } from './types';
import { BifrostProviderSyncLogger, BifrostVirtualKeyProviderConfig } from './types';
import { listBifrostVirtualKeys, updateBifrostVirtualKeyProviders } from './virtual-key-client';

/**
 * Ensures every Bifrost virtual key can access the providers/models we currently sync.
 *
 * Virtual keys are deny-by-default: a virtual key with no matching provider config for a given
 * provider is rejected with a 403 when used against that provider. This computes the desired
 * provider access from all active models.
 *
 * The admin owns all provider entries; providers absent from the desired config are removed. Model
 * lists are explicit (not `"*"`) so access doesn't depend on Bifrost's Model Catalog /
 * list-models sync, which can fail for custom or mocked providers.
 *
 */
export async function ensureBifrostVirtualKeyProviderAccess({
  bifrostAdminUrl,
  bifrostAdminUsername,
  bifrostAdminPassword,
  providerConfigs,
  logger,
}: {
  bifrostAdminUrl: string;
  bifrostAdminUsername?: string;
  bifrostAdminPassword?: string;
  providerConfigs: BifrostProviderConfig[];
  logger?: BifrostProviderSyncLogger;
}): Promise<void> {
  const allowedModelsByProvider = new Map<string, string[]>(
    providerConfigs.map((providerConfig) => [
      providerConfig.provider,
      [...new Set(providerConfig.keys.flatMap((key) => key.models))],
    ]),
  );

  const virtualKeys = await listBifrostVirtualKeys({
    bifrostAdminUrl,
    bifrostAdminUsername,
    bifrostAdminPassword,
    logger,
  });

  const failedVirtualKeyIds: string[] = [];

  for (const virtualKey of virtualKeys) {
    try {
      await syncVirtualKeyProviderAccess({
        bifrostAdminUrl,
        bifrostAdminUsername,
        bifrostAdminPassword,
        virtualKey,
        allowedModelsByProvider,
        logger,
      });
    } catch (error) {
      failedVirtualKeyIds.push(virtualKey.id);
      logger?.error?.('Error syncing Bifrost virtual key provider access', undefined, {
        virtualKeyId: virtualKey.id,
        ...(error instanceof BifrostProviderSyncError ? { status: error.status } : {}),
      });
    }
  }

  if (failedVirtualKeyIds.length > 0) {
    logger?.error?.('Error syncing Bifrost virtual key provider access', undefined, {
      virtualKeyIds: failedVirtualKeyIds,
    });
    throw new BifrostProviderSyncError();
  }
}

async function syncVirtualKeyProviderAccess({
  bifrostAdminUrl,
  bifrostAdminUsername,
  bifrostAdminPassword,
  virtualKey,
  allowedModelsByProvider,
  logger,
}: {
  bifrostAdminUrl: string;
  bifrostAdminUsername?: string;
  bifrostAdminPassword?: string;
  virtualKey: BifrostVirtualKey;
  allowedModelsByProvider: Map<string, string[]>;
  logger?: BifrostProviderSyncLogger;
}): Promise<void> {
  const managedProviderConfigs = buildManagedProviderConfigs(virtualKey, allowedModelsByProvider);
  if (haveEqualProviderAccess(managedProviderConfigs, virtualKey.provider_configs)) {
    return;
  }

  await updateBifrostVirtualKeyProviders({
    bifrostAdminUrl,
    bifrostAdminUsername,
    bifrostAdminPassword,
    virtualKeyId: virtualKey.id,
    providerConfigs: managedProviderConfigs,
    logger,
  });
}

function buildManagedProviderConfigs(
  virtualKey: BifrostVirtualKey,
  allowedModelsByProvider: Map<string, string[]>,
): BifrostVirtualKeyProviderConfig[] {
  return [...allowedModelsByProvider.entries()].map(([provider, allowedModels]) => {
    const existingProviderConfig = virtualKey.provider_configs.find(
      (providerConfig) => providerConfig.provider === provider,
    );

    return {
      ...existingProviderConfig,
      provider,
      allowed_models: allowedModels,
      key_ids: ['*'],
    };
  });
}

function haveEqualProviderAccess(
  a: BifrostVirtualKeyProviderConfig[],
  b: BifrostVirtualKeyProviderConfig[],
): boolean {
  if (a.length !== b.length) return false;

  const sortedA = [...a].sort((x, y) => x.provider.localeCompare(y.provider));
  const sortedB = [...b].sort((x, y) => x.provider.localeCompare(y.provider));

  return sortedA.every((configA, index) => {
    const configB = sortedB[index]!;
    return (
      configA.provider === configB.provider &&
      haveSameElements(configA.allowed_models, configB.allowed_models) &&
      haveSameElements(configA.key_ids ?? [], configB.key_ids ?? [])
    );
  });
}

function haveSameElements(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((value, index) => value === sortedB[index]);
}
