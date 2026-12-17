import { beforeEach, expect, it, vi } from 'vitest';

import { env } from '@/consts/env';

import { syncBifrostProvidersOrThrow } from './bifrost-provider-sync-service';

const { syncAllBifrostProviders } = vi.hoisted(() => ({ syncAllBifrostProviders: vi.fn() }));

vi.mock('@/consts/env', () => ({ env: { bifrostSyncUrl: undefined } }));
vi.mock('@ais-chat/api-database/bifrost-provider-sync', () => ({ syncAllBifrostProviders }));
vi.mock('@shared/logging', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarning: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

it.each([undefined, 'http://localhost:8090'])(
  'runs the direct sync only without a service URL (%s)',
  async (url) => {
    Object.assign(env, { bifrostSyncUrl: url });
    await syncBifrostProvidersOrThrow();
    expect(syncAllBifrostProviders).toHaveBeenCalledTimes(url ? 0 : 1);
  },
);
