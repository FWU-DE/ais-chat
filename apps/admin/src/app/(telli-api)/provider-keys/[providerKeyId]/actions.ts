'use server';

import { runServerAction } from '@shared/actions/run-server-action';

import { requireAdminAuth } from '@/auth/requireAdminAuth';
import {
  createProviderKey,
  deleteProviderKey,
  updateProviderKey,
} from '@/services/provider-key-service';
import type { SaveProviderKey } from '@/types/provider-key';

import { refreshAfterBifrostConfigSave } from '../../bifrost-sync/refresh-after-save';

export async function createProviderKeyAction(data: SaveProviderKey) {
  await requireAdminAuth();
  const result = await runServerAction('createProviderKeyAction', createProviderKey)(data);
  return refreshAfterBifrostConfigSave(result);
}

export async function updateProviderKeyAction(providerKeyId: string, data: SaveProviderKey) {
  await requireAdminAuth();
  const result = await runServerAction('updateProviderKeyAction', updateProviderKey)(
    providerKeyId,
    data,
  );
  return refreshAfterBifrostConfigSave(result);
}

export async function deleteProviderKeyAction(providerKeyId: string) {
  await requireAdminAuth();
  const result = await runServerAction('deleteProviderKeyAction', deleteProviderKey)(providerKeyId);
  return refreshAfterBifrostConfigSave(result);
}
