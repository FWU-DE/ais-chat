import {
  dbCreateProviderKey,
  dbDeleteProviderKey,
  dbGetAllProviderKeysWithModels,
  dbUpdateProviderKey,
  type LlmProviderKeyInsertModel,
} from '@ais-chat/api-database';
import {
  getLlmProviderKeySettingsSchema,
  isValidLlmProviderName,
} from '@ais-chat/api-database/llm-model';
import { logInfo } from '@shared/logging';

import { runDeleteOrThrowError } from '@/utils/run-delete-or-throw-error';

import { syncBifrostProvidersOrThrow } from './bifrost-provider-sync-service';

// settings is the raw JSON string from the form; it is parsed and validated here.
export type SaveProviderKey = Pick<LlmProviderKeyInsertModel, 'name' | 'provider'> & {
  settings: string;
  weight: number;
  isEnabled: boolean;
};

export async function getProviderKeys() {
  return dbGetAllProviderKeysWithModels();
}

function parseSettings(provider: string, value: string) {
  if (!isValidLlmProviderName(provider)) {
    throw new Error('The provider is reserved and cannot be used as a native Bifrost provider');
  }
  const settings = getLlmProviderKeySettingsSchema(provider).parse(JSON.parse(value));
  if (provider !== 'azure' || !('baseUrl' in settings) || !settings.baseUrl) return settings;
  return { ...settings, baseUrl: new URL(settings.baseUrl).origin };
}

export async function createProviderKey(data: SaveProviderKey) {
  const providerKey = await dbCreateProviderKey({
    name: data.name,
    provider: data.provider,
    settings: parseSettings(data.provider, data.settings),
    weight: data.weight,
    isEnabled: data.isEnabled,
  });
  if (!providerKey) throw new Error('Failed to create provider key');

  await syncBifrostProvidersOrThrow();
  logInfo('Provider key was created successfully', { providerKeyId: providerKey.id });
  return providerKey;
}

export async function updateProviderKey(providerKeyId: string, data: SaveProviderKey) {
  const providerKeys = await getProviderKeys();
  if (!providerKeys.some(({ id }) => id === providerKeyId)) {
    throw new Error('Provider key not found');
  }

  const providerKey = await dbUpdateProviderKey(providerKeyId, {
    name: data.name,
    provider: data.provider,
    settings: parseSettings(data.provider, data.settings),
    weight: data.weight,
    isEnabled: data.isEnabled,
  });
  if (!providerKey) throw new Error('Failed to update provider key');

  await syncBifrostProvidersOrThrow();
  logInfo('Provider key was updated successfully', { providerKeyId });
  return providerKey;
}

export async function deleteProviderKey(providerKeyId: string) {
  const deleted = await runDeleteOrThrowError(
    () => dbDeleteProviderKey(providerKeyId),
    'Provider-Key kann nicht gelöscht werden, da noch Daten damit verknüpft sind.',
  );
  if (!deleted) throw new Error('Provider key not found');

  await syncBifrostProvidersOrThrow();
  logInfo('Provider key was deleted successfully', { providerKeyId });
}
