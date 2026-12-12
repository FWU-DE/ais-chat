import {
  type ApiKeyCreateInput,
  type ApiKeyUpdateInput,
  dbCreateJustTheApiKey,
  dbDeleteApiKey,
  dbGetAllApiKeysByProjectId,
  dbGetApiKey,
  dbUpdateApiKey,
} from '@ais-chat/api-database';
import { logInfo } from '@shared/logging';

import { runDeleteOrThrowError } from '@/utils/run-delete-or-throw-error';

export async function getApiKeys(projectId: string) {
  return dbGetAllApiKeysByProjectId(projectId);
}

export async function getSingleApiKey(projectId: string, apiKeyId: string) {
  const apiKey = await dbGetApiKey(projectId, apiKeyId);
  if (!apiKey) throw new Error('API key not found');
  return apiKey;
}

export async function createApiKey(
  projectId: string,
  apiKeyData: Omit<ApiKeyCreateInput, 'projectId'>,
) {
  const result = await dbCreateJustTheApiKey({
    ...apiKeyData,
    projectId,
  });

  logInfo('API Key was created successfully', { projectId, apiKeyData });

  return result;
}

export async function updateApiKey(
  projectId: string,
  apiKeyId: string,
  apiKeyData: ApiKeyUpdateInput,
) {
  const result = await dbUpdateApiKey(projectId, apiKeyId, apiKeyData);

  logInfo('API Key was updated successfully', { projectId, apiKeyId, apiKeyData });

  return result;
}

export async function deleteApiKey(projectId: string, apiKeyId: string) {
  const apiKey = await dbGetApiKey(projectId, apiKeyId);
  if (!apiKey) throw new Error('API key not found');

  await runDeleteOrThrowError(
    () => dbDeleteApiKey(apiKeyId),
    'API-Schlüssel kann nicht gelöscht werden, da er noch verwendet wird.',
  );

  logInfo('API Key was deleted successfully', { projectId, apiKeyId });
}
