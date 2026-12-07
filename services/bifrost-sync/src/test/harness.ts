import { vi } from 'vitest';

import type { syncAll } from '../bifrost-sync-core';
import { Orchestrator, type OrchestratorOptions } from '../orchestrator';
import type { SyncRequest } from '../schemas';
import { createServer } from '../server';
import { FakeCluster } from './fake-cluster';
import { MemoryStateStore } from './memory-state-store';

export const TOKEN = 'test-token-0123456789';

// Test strings only, never real provider keys.
export const SECRET = {
  a1: 'sk-test-a-1',
  a2: 'sk-test-a-2',
  b1: 'sk-test-b-1',
  b2: 'sk-test-b-2',
  c1: 'sk-test-c-1',
  d1: 'sk-test-d-1',
};

type Providers = SyncRequest['providers'];

const keyOf = (name: string, value: string, models: string[]) => ({
  name,
  value,
  models,
  weight: 1,
});

export const targetProviders = (): Providers => [
  { provider: 'pa', keys: [keyOf('ka', SECRET.a2, ['fast', 'extra'])] },
  { provider: 'pb', keys: [keyOf('kb', SECRET.b1, ['fast'])] },
  { provider: 'pd', keys: [keyOf('kd', SECRET.d1, ['fast'])] },
];

export const syncRequest = (
  overrides: Partial<SyncRequest> = {},
): SyncRequest & Record<string, unknown> => ({
  contentHash: 'hash-target',
  providers: targetProviders(),
  ...overrides,
});

export type LogLine = { level: 'info' | 'error'; obj: Record<string, unknown>; msg: string };

export async function createHarness(
  options: Partial<OrchestratorOptions> & { replicas?: number } = {},
) {
  const { replicas = 2, ...overrides } = options;
  const cluster = new FakeCluster(replicas);
  const sync = vi.fn<typeof syncAll>().mockResolvedValue([]);
  const store = new MemoryStateStore();
  const logs: LogLine[] = [];
  const fatalErrors: unknown[] = [];
  const logger = {
    info: (obj: Record<string, unknown>, msg: string) => logs.push({ level: 'info', obj, msg }),
    error: (obj: Record<string, unknown>, msg: string) => logs.push({ level: 'error', obj, msg }),
  };
  const orchestratorOptions: OrchestratorOptions = {
    adminUsername: 'admin',
    adminPassword: 'admin-test-password',
    rolloutTimeoutMs: 5000,
    onFatal: (error) => fatalErrors.push(error),
    restartRetryDelayMs: 1,
    ...overrides,
  };
  const makeOrchestrator = () =>
    new Orchestrator(cluster, store, orchestratorOptions, logger, sync);
  const orchestrator = makeOrchestrator();
  const app = createServer(orchestrator, { token: TOKEN });
  await app.ready();

  const auth = { authorization: `Bearer ${TOKEN}` };
  const post = (payload: unknown) =>
    app.inject({ method: 'POST', url: '/v1/syncs', headers: auth, payload: payload as object });
  const status = async () =>
    (await app.inject({ method: 'GET', url: '/v1/status', headers: auth })).json<{
      phase: string;
      lastRun?: {
        result: string;
        errors: { provider: string; step: string; message: string }[];
        note?: string;
      };
      lastSyncedHash?: string;
      writerUnavailable?: boolean;
    }>();

  return {
    cluster,
    sync,
    store,
    logs,
    fatalErrors,
    orchestrator,
    makeOrchestrator,
    app,
    auth,
    post,
    status,
    runToEnd: async () => orchestrator.whenIdle(),
    close: async () => {
      await app.close();
    },
  };
}

export type Harness = Awaited<ReturnType<typeof createHarness>>;
