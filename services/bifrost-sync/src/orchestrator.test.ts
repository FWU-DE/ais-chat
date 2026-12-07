import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { KubeError } from './kube-client';
import { createHarness, type Harness, SECRET, syncRequest } from './test/harness';
import type { State } from './types';

let h: Harness;
const failWritesOn =
  (provider: string) => (r: { method: string; body?: Record<string, unknown> }) =>
    r.method === 'POST' && r.body?.provider === provider;
const writes = () => h.cluster.requests.filter((r) => r.method !== 'GET');

beforeEach(async () => {
  h = await createHarness();
  h.seedBaseline();
});
afterEach(() => h.close());

describe('sync', () => {
  test('syncs on one pod, restarts all pods and sets lastSyncedHash', async () => {
    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
    expect((await h.status()).lastSyncedHash).toBe('hash-target');
    expect(new Set(writes().map((r) => r.pod))).toEqual(new Set(['bifrost-a']));
    expect(h.cluster.patches).toHaveLength(1);
    for (const name of ['bifrost-c', 'bifrost-d']) {
      const pod = h.cluster.podByName(name);
      expect([...pod.memory.providers.keys()].sort()).toEqual(['pa', 'pb', 'pd']);
      expect(pod.memory.providers.get('pa')!.keys[0]!.value).toBe(SECRET.a2);
    }
  });

  test('the steps follow the phases', async () => {
    const steps: string[] = [];
    const original = h.store.write.bind(h.store);
    h.store.write = (state, version) => {
      steps.push(`${state.phase}:${state.run?.step}`);
      return original(state, version);
    };
    await h.post(syncRequest());
    await h.runToEnd();
    expect(steps).toEqual(['syncing:sync', 'restarting:rollout', 'idle:rollout']);
  });

  test('partial failure ends failed and restarts all pods without rollback', async () => {
    h.cluster.faults = [failWritesOn('pd')];
    await h.post(syncRequest());
    await h.runToEnd();
    const status = await h.status();
    expect(status.phase).toBe('failed');
    expect(status.lastRun?.errors).toEqual([
      { provider: 'pd', step: 'provider', message: 'Bifrost responded with HTTP 500' },
    ]);
    expect(status.lastSyncedHash).toBeUndefined();
    expect(h.cluster.db.providers.get('pa')!.keys[0]!.value).toBe(SECRET.a2);
    expect(h.cluster.patches).toHaveLength(1);
    expect(h.logs.some((line) => line.level === 'error' && line.msg === 'run failed')).toBe(true);
    h.cluster.faults = [];
    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
  });

  test('a rollout that does not finish ends failed and blocks further writes', async () => {
    h.cluster.rolloutStuck = true;
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.status()).phase).toBe('failed');
    expect((await h.status()).lastRun?.note).toContain('rollout:');
    h.cluster.requests.length = 0;
    expect((await h.post(syncRequest())).statusCode).toBe(409);
    expect(h.cluster.requests).toHaveLength(0);
  });
});

describe('hash and preconditions', () => {
  test('a matching hash skips writes, state changes and restarts', async () => {
    await h.post(syncRequest());
    await h.runToEnd();
    const before = JSON.stringify(h.store.state);
    h.cluster.requests.length = 0;
    h.cluster.setReady('bifrost-d', false);
    h.cluster.rolloutBlocked = true;
    const response = await h.post(syncRequest());
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ unchanged: true });
    expect(h.cluster.requests).toHaveLength(0);
    expect(h.cluster.patches).toHaveLength(1);
    expect(JSON.stringify(h.store.state)).toBe(before);
  });

  test('a different hash starts another sync', async () => {
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.post(syncRequest({ contentHash: 'hash-other' }))).statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).lastSyncedHash).toBe('hash-other');
  });

  test('failed never skips even when the hash matches an earlier success', async () => {
    await h.post(syncRequest());
    await h.runToEnd();
    h.cluster.restartFailures = [new KubeError(403, 'PATCH', '/deployments/bifrost')];
    await h.post(syncRequest({ contentHash: 'hash-new' }));
    await h.runToEnd();
    await h.cluster.replaceAllPods();
    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
  });

  test('lets only one parallel start through', async () => {
    const responses = await Promise.all(Array.from({ length: 6 }, () => h.post(syncRequest())));
    expect(responses.filter((r) => r.statusCode === 202)).toHaveLength(1);
    expect(responses.filter((r) => r.statusCode === 409)).toHaveLength(5);
    await h.runToEnd();
  });

  test('rejects pods that are not ready or an unfinished rollout', async () => {
    h.cluster.setReady('bifrost-b', false);
    expect((await h.post(syncRequest())).statusCode).toBe(409);
    h.cluster.setReady('bifrost-b', true);
    h.cluster.rolloutBlocked = true;
    expect((await h.post(syncRequest())).statusCode).toBe(409);
    expect(writes()).toHaveLength(0);
  });

  test('rejects fewer pods than the Deployment wants', async () => {
    h.cluster.removePod('bifrost-b');
    expect((await h.post(syncRequest())).statusCode).toBe(409);
  });

  test('rejects a Deployment scaled to zero without saving state', async () => {
    await h.close();
    h = await createHarness({ replicas: 0 });
    expect((await h.post(syncRequest())).statusCode).toBe(409);
    expect(h.store.state.phase).toBe('idle');
  });

  test('a rejected patch blocks stale pods until all have been replaced', async () => {
    const oldPods = h.cluster.uids();
    h.cluster.restartFailures = [new KubeError(403, 'PATCH', '/deployments/bifrost')];
    await h.post(syncRequest());
    await h.runToEnd();
    expect(h.store.state.podsAtLastWrite).toEqual(oldPods);
    expect((await h.post(syncRequest())).json().stalePods).toEqual(['bifrost-a', 'bifrost-b']);
    await h.cluster.replaceOnePod('bifrost-a');
    expect((await h.post(syncRequest())).json().stalePods).toEqual(['bifrost-b']);
    await h.cluster.replaceAllPods();
    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
  });

  test('a lost lock answers 409 without exiting', async () => {
    const original = h.store.write.bind(h.store);
    h.store.write = (state, version) => original(state, `${version}-stale`);
    expect((await h.post(syncRequest())).statusCode).toBe(409);
    expect(h.fatalErrors).toHaveLength(0);
  });
});

describe('restart retries and recovery', () => {
  const run = (extra: Partial<NonNullable<State['run']>> = {}) => ({
    id: 'run-1',
    startedAt: new Date().toISOString(),
    step: 'rollout',
    contentHash: 'hash-target',
    ...extra,
  });

  test('transient patches retry with the same annotation; 403 does not retry', async () => {
    h.cluster.restartFailures = [
      new KubeError(503, 'PATCH', '/deployments/bifrost'),
      new Error('fetch failed'),
    ];
    await h.post(syncRequest());
    await h.runToEnd();
    expect(h.cluster.restartCalls).toBe(3);
    expect(h.cluster.patches).toHaveLength(1);
    expect((await h.status()).lastRun?.result).toBe('ok');
    h.cluster.restartFailures = [new KubeError(403, 'PATCH', '/deployments/bifrost')];
    await h.post(syncRequest({ contentHash: 'other' }));
    await h.runToEnd();
    expect(h.cluster.restartCalls).toBe(4);
    expect((await h.status()).lastRun?.note).toContain('403');
  });

  test('syncing becomes failed and all pods restart', async () => {
    h.store.state = { phase: 'syncing', run: run({ step: 'sync' }) };
    const next = h.makeOrchestrator();
    await next.recover();
    await next.whenIdle();
    expect(h.store.state.phase).toBe('failed');
    expect(h.store.state.lastRun?.note).toContain('restarted during syncing');
    expect(h.store.state.lastSyncedHash).toBeUndefined();
    expect(h.cluster.patches).toHaveLength(1);
  });

  test.each([true, false])(
    'restarting resumes the persisted patch (already patched: %s)',
    async (patched) => {
      const restartedAt = '2026-11-25T08:00:00.000Z';
      if (patched) await h.cluster.restart(restartedAt);
      h.store.state = {
        phase: 'restarting',
        run: run({ restartedAt, outcome: { result: 'ok', errors: [] } }),
      };
      const next = h.makeOrchestrator();
      await next.recover();
      await next.whenIdle();
      expect(h.cluster.patches).toEqual([restartedAt]);
      expect(h.store.state.phase).toBe('idle');
      expect(h.store.state.lastSyncedHash).toBe('hash-target');
    },
  );

  test('a lost first state response exits and recovery finishes the run', async () => {
    const original = h.store.write.bind(h.store);
    h.store.write = async (state, version) => {
      await original(state, version);
      throw new Error('timeout');
    };
    expect((await h.post(syncRequest())).statusCode).toBe(500);
    expect(h.fatalErrors).toHaveLength(1);
    expect(h.store.state.phase).toBe('syncing');
    h.store.write = original;
    const next = h.makeOrchestrator();
    await next.recover();
    await next.whenIdle();
    expect(h.store.state.phase).toBe('failed');
    expect(h.cluster.patches).toHaveLength(1);
  });

  test('an unsaved final state exits without a second restart', async () => {
    const original = h.store.write.bind(h.store);
    h.store.write = (state, version) =>
      state.phase === 'idle'
        ? Promise.reject(new Error('etcd unavailable'))
        : original(state, version);
    await h.post(syncRequest());
    await h.runToEnd();
    expect(h.fatalErrors).toHaveLength(1);
    expect(h.cluster.patches).toHaveLength(1);
    expect(h.store.state.phase).toBe('restarting');
  });

  test('recovery rejects if it cannot persist restarting after interrupted writes', async () => {
    h.store.state = { phase: 'syncing', run: run() };
    h.store.write = () => Promise.reject(new Error('etcd unavailable'));
    await expect(h.makeOrchestrator().recover()).rejects.toThrow('etcd unavailable');
    expect(h.cluster.patches).toHaveLength(0);
  });

  test('idle recovery leaves state untouched', async () => {
    h.store.state = { phase: 'idle', lastSyncedHash: 'x' };
    await h.makeOrchestrator().recover();
    expect(h.store.state).toEqual({ phase: 'idle', lastSyncedHash: 'x' });
    expect(h.cluster.patches).toHaveLength(0);
  });
});

test('logs and status contain no keys, tokens, passwords or upstream response bodies', async () => {
  h.cluster.faults = [failWritesOn('pd')];
  await h.post(syncRequest());
  await h.runToEnd();
  const output = JSON.stringify({ logs: h.logs, status: await h.status(), state: h.store.state });
  for (const secret of [
    ...Object.values(SECRET),
    'test-token-0123456789',
    'admin-test-password',
    'boom',
  ]) {
    expect(output).not.toContain(secret);
  }
});
