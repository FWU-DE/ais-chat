import { dbGetAllProviderKeysWithModels } from '@ais-chat/api-database';
import { buildBifrostProviderConfigs } from '@ais-chat/api-database/bifrost-provider-sync';
import {
  type SyncRequest,
  syncRestartRequiredSchema,
  type SyncStatus,
  syncStatusSchema,
} from '@ais-chat/api-database/bifrost-provider-sync/contract';
import { hashProviderConfigs } from '@ais-chat/api-database/bifrost-provider-sync/core';
import { cache } from 'react';

import { env } from '@/consts/env';

import { readBifrostSyncToken } from './bifrost-sync-token';

type LastRun = NonNullable<SyncStatus['lastRun']>;

export type BifrostSyncStatus = {
  phase: SyncStatus['phase'];
  configuration: 'unknown' | 'synced' | 'needs-sync';
  lastRun?: {
    result: LastRun['result'];
    errors: Pick<LastRun['errors'][number], 'provider' | 'step'>[];
  };
  rolloutFailureRunId?: string;
};

export type BifrostSyncConfirmation = {
  emptyProviders?: boolean;
  restartedAfterRunId?: string;
};

type StartResult =
  | { kind: 'confirm-restart'; runId: string }
  | {
      kind:
        | 'confirm-empty'
        | 'started'
        | 'unchanged'
        | 'conflict'
        | 'invalid'
        | 'unavailable'
        | 'unknown';
    };

async function requestSyncService(path: string, body?: string) {
  const { bifrostSyncUrl } = env;
  if (!bifrostSyncUrl) return undefined;

  // Credential failures happen before sending: this request cannot have started a sync.
  const bifrostSyncToken = await readBifrostSyncToken().catch(() => undefined);
  if (!bifrostSyncToken) return undefined;

  try {
    return await fetch(new URL(path, bifrostSyncUrl), {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: `Bearer ${bifrostSyncToken}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Do not forward request errors: they may include credentials.
    return null;
  }
}

async function readSyncStatus(): Promise<SyncStatus | null> {
  const response = await requestSyncService('/v1/status');
  if (response?.status !== 200) return null;
  const parsed = syncStatusSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

function getRolloutFailureRunId(status: SyncStatus) {
  return status.lastRun?.note?.startsWith('rollout:') ? status.lastRun.id : undefined;
}

const loadDesiredProviders = async () =>
  buildBifrostProviderConfigs(await dbGetAllProviderKeysWithModels());

export const getBifrostSyncStatus = cache(async (): Promise<BifrostSyncStatus | null> => {
  const status = await readSyncStatus();
  if (!status) return null;

  const { phase, lastRun, lastSyncedHash } = status;
  let configuration: BifrostSyncStatus['configuration'] = 'unknown';
  if (phase === 'failed') {
    // A failed sync can have partially written a different configuration.
    configuration = 'needs-sync';
  } else if (phase === 'idle' && lastSyncedHash !== undefined) {
    try {
      configuration =
        hashProviderConfigs(await loadDesiredProviders()) === lastSyncedHash
          ? 'synced'
          : 'needs-sync';
    } catch {
      // Query errors can include provider-key data. Keep the status unavailable.
      return null;
    }
  }

  return {
    phase,
    configuration,
    lastRun: lastRun && {
      result: lastRun.result,
      errors: lastRun.errors.map(({ provider, step }) => ({ provider, step })),
    },
    rolloutFailureRunId: getRolloutFailureRunId(status),
  };
});

export async function startBifrostSync(
  confirmation: BifrostSyncConfirmation,
): Promise<StartResult> {
  const status = await readSyncStatus();
  if (!status) return { kind: 'unavailable' };
  if (status.phase === 'syncing' || status.phase === 'restarting') return { kind: 'conflict' };
  const rolloutFailureRunId = getRolloutFailureRunId(status);
  if (rolloutFailureRunId && confirmation.restartedAfterRunId !== rolloutFailureRunId) {
    return { kind: 'confirm-restart', runId: rolloutFailureRunId };
  }

  const providers = await loadDesiredProviders().catch(() => null);
  if (!providers) return { kind: 'unavailable' };
  if (providers.length === 0 && confirmation.emptyProviders !== true) {
    return { kind: 'confirm-empty' };
  }

  const request: SyncRequest = { providers, restartedAfterRunId: confirmation.restartedAfterRunId };
  const response = await requestSyncService('/v1/syncs', JSON.stringify(request));
  if (response === undefined) return { kind: 'unavailable' };
  switch (response?.status) {
    case 202:
      return { kind: 'started' };
    case 200:
      return { kind: 'unchanged' };
    case 409: {
      const conflict = syncRestartRequiredSchema.safeParse(await response.json().catch(() => null));
      if (conflict.success) {
        return { kind: 'confirm-restart', runId: conflict.data.rolloutFailureRunId };
      }
      return { kind: 'conflict' };
    }
    case 422:
      return { kind: 'invalid' };
    case 401:
    case 503:
      return { kind: 'unavailable' };
    default:
      return { kind: 'unknown' };
  }
}
