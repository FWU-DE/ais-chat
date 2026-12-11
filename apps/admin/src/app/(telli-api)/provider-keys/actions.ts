'use server';

import { runServerAction } from '@shared/actions/run-server-action';
import { z } from 'zod';

import { requireAdminAuth } from '@/auth/requireAdminAuth';
import { getBifrostSyncStatus, startBifrostSync } from '@/services/bifrost-sync-service';
import { getProviderKeys } from '@/services/provider-key-service';

export async function getProviderKeysAction() {
  await requireAdminAuth();
  return runServerAction('getProviderKeysAction', getProviderKeys)();
}

export async function getBifrostSyncStatusAction() {
  await requireAdminAuth();
  return runServerAction('getBifrostSyncStatusAction', getBifrostSyncStatus)();
}

const syncConfirmationSchema = z.object({
  emptyProviders: z.boolean().optional(),
  restartedAfterRunId: z.uuid().optional(),
});

export async function startBifrostSyncAction(confirmation: z.infer<typeof syncConfirmationSchema>) {
  await requireAdminAuth();
  return runServerAction('startBifrostSyncAction', () =>
    startBifrostSync(syncConfirmationSchema.parse(confirmation)),
  )();
}
