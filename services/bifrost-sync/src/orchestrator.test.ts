import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { KubeError } from './kube-client';
import { keyOf } from './test/fake-bifrost';
import { createHarness, type Harness, SECRET, syncRequest } from './test/harness';
import type { State } from './types';

let h: Harness;

const failWritesOn =
  (provider: string) => (r: { method: string; body?: Record<string, unknown> }) =>
    r.method === 'POST' && r.body?.provider === provider;

const writes = (cluster: Harness['cluster']) => cluster.requests.filter((r) => r.method !== 'GET');

beforeEach(async () => {
  h = await createHarness();
  h.seedBaseline();
});
afterEach(() => h.close());

describe('successful run', () => {
  test('syncs on one pod, restarts all pods through the Deployment and sets lastSyncedHash', async () => {
    const response = await h.post(syncRequest());
    expect(response.statusCode).toBe(202);
    await h.runToEnd();

    const status = await h.status();
    expect(status.phase).toBe('idle');
    expect(status.lastRun?.result).toBe('ok');
    expect(status.lastSyncedHash).toBe('hash-target');
    expect(new Set(writes(h.cluster).map((r) => r.pod))).toEqual(new Set(['bifrost-a']));
    expect(h.cluster.patches).toHaveLength(1);
    // All pods are new and hold the new state.
    for (const name of ['bifrost-c', 'bifrost-d']) {
      const pod = h.cluster.podByName(name);
      expect([...pod.memory.providers.keys()].sort()).toEqual(['pa', 'pb', 'pd']);
      expect(pod.memory.providers.get('pa')!.keys[0]!.value).toBe(SECRET.a2);
    }
  });

  test('checks GET /api/providers on every pod after the rollout', async () => {
    await h.post(syncRequest());
    await h.runToEnd();

    const events = h.cluster.events;
    const patch = events.indexOf('patch');
    for (const name of ['bifrost-c', 'bifrost-d']) {
      expect(events.indexOf(`GET /api/providers ${name}`, patch)).toBeGreaterThan(patch);
    }
  });

  test('the step is set only through the run state and follows the phases', async () => {
    const steps: (string | undefined)[] = [];
    const original = h.store.write.bind(h.store);
    h.store.write = (state, version) => {
      steps.push(`${state.phase}:${state.run?.step}`);
      return original(state, version);
    };
    await h.post(syncRequest());
    await h.runToEnd();

    expect(steps).toEqual(['syncing:sync', 'restarting:rollout', 'idle:rollout']);
  });

  test('the sync always writes on a Ready pod, never on a pod that is not Ready', async () => {
    h.cluster.setReady('bifrost-a', false);
    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(409);
    expect(writes(h.cluster)).toHaveLength(0);
  });
});

describe('read back after the sync', () => {
  test('a write that Bifrost stores differently counts as a sync error and rolls back', async () => {
    // Bifrost stores the target value of `ka` with another weight. The baseline value is stored as sent.
    h.cluster.quirks = {
      rewriteKey: (key) => (key.value === SECRET.a2 ? { ...key, weight: 7 } : key),
    };
    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.lastRun?.result).toBe('rolled_back');
    expect(status.lastRun?.errors).toContainEqual({
      provider: 'pa',
      step: 'verify',
      message: 'key ka: weight differs',
    });
  });

  test('a rollback whose read back differs is a failed rollback', async () => {
    h.cluster.quirks = { rewriteKey: (key) => ({ ...key, weight: 7 }) };
    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.lastRun?.result).toBe('failed');
    expect(status.lastRun?.rollbackErrors.length).toBeGreaterThan(0);
  });
});

describe('rollback', () => {
  test('partial failure rolls back with clear text from the baseline', async () => {
    h.cluster.faults = [failWritesOn('pd')];
    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.lastRun?.result).toBe('rolled_back');
    expect(status.lastRun?.errors).toEqual([
      { provider: 'pd', step: 'provider', message: 'Bifrost responded with HTTP 500' },
    ]);
    expect(status.lastSyncedHash).toBeUndefined();

    const db = h.cluster.db.providers;
    expect(db.get('pa')!.keys[0]!.value).toBe(SECRET.a1);
    expect(db.get('pb')!.keys.map((k) => [k.name, k.value])).toEqual(
      expect.arrayContaining([
        ['kb', SECRET.b1],
        ['kb2', SECRET.b2],
      ]),
    );
    expect(db.has('pd')).toBe(false);

    const recreated = h.cluster.requests.filter(
      (r) => r.method === 'POST' && r.path === '/api/providers/pb/keys',
    );
    expect(recreated.map((r) => (r.body as { value: string }).value)).toContain(SECRET.b2);
    // Values are clear text, never a masked value copied from a GET response.
    const keyValues = writes(h.cluster)
      .filter((r) => r.path.includes('/keys') && r.method !== 'DELETE')
      .map((r) => (r.body as { value: string }).value);
    expect(keyValues.length).toBeGreaterThan(0);
    for (const value of keyValues) expect(value).not.toContain('*');
  });

  test('the rollout follows a successful rollback, and all pods load the DB state', async () => {
    h.cluster.faults = [failWritesOn('pd')];
    await h.post(syncRequest());
    await h.runToEnd();

    expect(h.cluster.patches).toHaveLength(1);
    expect((await h.status()).phase).toBe('idle');
    for (const name of ['bifrost-c', 'bifrost-d']) {
      const keys = h.cluster.podByName(name).memory.providers.get('pb')!.keys;
      expect(keys.map((k) => k.name).sort()).toEqual(['kb', 'kb2']);
    }
    // Both pods hold the same key IDs, so the next provider PUT works on either of them.
    const idsOf = (name: string) =>
      h.cluster
        .podByName(name)
        .memory.providers.get('pb')!
        .keys.map((k) => k.id)
        .sort();
    expect(idsOf('bifrost-c')).toEqual(idsOf('bifrost-d'));
  });

  test('a failed rollback ends failed, restarts all pods anyway and logs on error level', async () => {
    h.cluster.faults = [(r) => r.method !== 'GET'];
    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.phase).toBe('failed');
    expect(status.lastRun?.result).toBe('failed');
    expect(status.lastRun?.rollbackErrors.length).toBeGreaterThan(0);
    expect(h.cluster.patches).toHaveLength(1);
    const logged = h.logs.find((l) => l.level === 'error' && l.msg === 'run failed');
    expect(logged).toBeDefined();
    expect(JSON.stringify(logged)).not.toContain('sk-test');
  });

  test('there is no second rollback attempt on a replacement pod', async () => {
    h.cluster.faults = [(r) => r.pod === 'bifrost-a' && r.method !== 'GET'];
    await h.post(syncRequest());
    await h.runToEnd();

    expect((await h.status()).lastRun?.result).toBe('failed');
    expect(new Set(writes(h.cluster).map((r) => r.pod))).toEqual(new Set(['bifrost-a']));
  });

  test('a new sync after failed may start on any Ready pod', async () => {
    h.cluster.faults = [(r) => r.method !== 'GET'];
    await h.post(syncRequest());
    await h.runToEnd();
    h.cluster.faults = [];
    h.cluster.requests.length = 0;

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
  });

  test('error details in the status never contain request data', async () => {
    h.cluster.faults = [failWritesOn('pd')];
    await h.post(syncRequest());
    await h.runToEnd();

    const text = JSON.stringify(await h.status());
    for (const secret of Object.values(SECRET)) expect(text).not.toContain(secret);
    expect(text).not.toContain('boom');
  });
});

describe('check after the rollout', () => {
  test('a pod that answers GET /api/providers with 500 ends the run failed', async () => {
    h.cluster.newPodHealthy = (name) => name !== 'bifrost-d';
    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.phase).toBe('failed');
    expect(status.lastRun?.result).toBe('failed');
    expect(status.lastRun?.errors).toContainEqual({
      provider: '*',
      step: 'pod-check',
      message: 'pod bifrost-d: GET /api/providers failed',
    });
    expect(status.lastSyncedHash).toBeUndefined();
    const logged = h.logs.find((l) => l.level === 'error' && l.msg === 'run failed');
    expect(logged).toBeDefined();
  });

  test('does not check a pod that is shutting down when the rollout returns', async () => {
    // Measured in kind: the last old pod is still listed as Terminating when the Deployment is complete.
    const original = h.cluster.waitForRollout.bind(h.cluster);
    h.cluster.waitForRollout = async () => {
      await original();
      await h.cluster.addTerminatingPod();
    };

    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.lastRun?.result).toBe('ok');
    expect(status.lastRun?.errors).toEqual([]);
    const checked = h.cluster.events.filter((e) => e.startsWith('GET /api/providers')).length;
    expect(checked).toBeGreaterThanOrEqual(2);
  });

  test('a rollout that does not finish ends the run failed', async () => {
    h.cluster.rolloutStuck = true;
    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.phase).toBe('failed');
    expect(status.lastRun?.note).toContain('rollout:');
  });

  test('the check also runs after a rollback and keeps the rollback result in the errors', async () => {
    h.cluster.faults = [failWritesOn('pd')];
    h.cluster.newPodHealthy = () => false;
    await h.post(syncRequest());
    await h.runToEnd();

    const status = await h.status();
    expect(status.lastRun?.result).toBe('failed');
    expect(status.lastRun?.errors.map((e) => e.step)).toEqual([
      'provider',
      'pod-check',
      'pod-check',
    ]);
  });
});

describe('a sync of the state that is already in place', () => {
  const syncOk = async () => {
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
  };
  const untouched = () => {
    h.cluster.requests.length = 0;
    return { stateBefore: JSON.stringify(h.store.state), patchesBefore: h.cluster.patches.length };
  };

  test('is skipped with 200 and { unchanged: true }, and touches nothing', async () => {
    await syncOk();
    const before = untouched();

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ unchanged: true });
    expect(h.cluster.requests).toHaveLength(0);
    expect(h.cluster.patches).toHaveLength(before.patchesBefore);
    expect(JSON.stringify(h.store.state)).toBe(before.stateBefore);
  });

  test('can be repeated any number of times', async () => {
    await syncOk();
    for (let i = 0; i < 3; i++) {
      expect((await h.post(syncRequest())).statusCode).toBe(200);
    }
    expect(h.cluster.patches).toHaveLength(1);
  });

  test('does not write a state, so it does not need the lock', async () => {
    await syncOk();
    const original = h.store.write.bind(h.store);
    let writes = 0;
    h.store.write = (state, version) => {
      writes++;
      return original(state, version);
    };

    await h.post(syncRequest());

    expect(writes).toBe(0);
  });

  test('is skipped although a pod is not Ready or a rollout hangs, because nothing is written', async () => {
    await syncOk();
    h.cluster.setReady('bifrost-d', false);
    h.cluster.rolloutBlocked = true;

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(200);
  });

  test('is not skipped when the content hash differs', async () => {
    await syncOk();

    const response = await h.post(syncRequest({ contentHash: 'hash-other' }));

    expect(response.statusCode).toBe(202);
    expect(response.json().runId).toEqual(expect.any(String));
    await h.runToEnd();
    expect((await h.status()).lastSyncedHash).toBe('hash-other');
  });

  test('is not skipped before the first successful sync', async () => {
    expect(h.store.state.lastSyncedHash).toBeUndefined();

    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
  });

  test('is not skipped after a rollback: lastSyncedHash is that of the older state', async () => {
    await syncOk();
    // A new state whose sync fails halfway: it ends rolled back and keeps the old hash.
    const next = syncRequest({
      contentHash: 'hash-new',
      providers: [
        ...syncRequest().providers,
        { provider: 'pe', keys: [keyOf('ke', 'sk-test-e-1', ['fast'])] },
      ],
    });
    h.cluster.faults = [failWritesOn('pe')];
    await h.post(next);
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('rolled_back');
    expect((await h.status()).lastSyncedHash).toBe('hash-target');
    h.cluster.faults = [];

    // Sending the new state again is a real sync, not a repeat.
    const again = await h.post(next);

    expect(again.statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
  });

  test('is not skipped when the last run ended failed, even if the hash matches', async () => {
    await syncOk();
    h.cluster.restartFailures = [new KubeError(403, 'PATCH', '/deployments/bifrost')];
    await h.post(syncRequest({ contentHash: 'hash-new' }));
    await h.runToEnd();
    expect((await h.status()).phase).toBe('failed');
    expect(h.store.state.lastSyncedHash).toBe('hash-target');
    await h.cluster.replaceAllPods();

    // The matching hash is the one of the run before. `failed` means the state is unclear.
    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(202);
    await h.runToEnd();
  });

  test('stays a 409 while a run is active', async () => {
    const first = await h.post(syncRequest());
    const second = await h.post(syncRequest());

    expect(second.statusCode).toBe(409);
    expect(second.json().runId).toBe(first.json().runId);
    await h.runToEnd();
  });

  test('an invalid body is still a 422, also when the hash matches', async () => {
    await syncOk();

    const response = await h.post({ ...syncRequest(), providers: [{ provider: 'p', keys: 'x' }] });

    expect(response.statusCode).toBe(422);
  });

  test('is logged without the hash and without any key', async () => {
    await syncOk();
    h.logs.length = 0;

    await h.post(syncRequest());

    const output = JSON.stringify(h.logs);
    expect(output).toContain('sync skipped');
    expect(output).not.toContain('hash-target');
    for (const secret of Object.values(SECRET)) expect(output).not.toContain(secret);
  });
});

describe('locking and preconditions', () => {
  test('answers 409 with the running runId while a run is in progress', async () => {
    const first = await h.post(syncRequest());
    const second = await h.post(syncRequest());

    expect(second.statusCode).toBe(409);
    expect(second.json().runId).toBe(first.json().runId);
    await h.runToEnd();
  });

  test('lets exactly one of several parallel starts through', async () => {
    const responses = await Promise.all(Array.from({ length: 6 }, () => h.post(syncRequest())));

    expect(responses.filter((r) => r.statusCode === 202)).toHaveLength(1);
    expect(responses.filter((r) => r.statusCode === 409)).toHaveLength(5);
    await h.runToEnd();
  });

  test('answers 409 while a pod is not ready', async () => {
    h.cluster.setReady('bifrost-b', false);
    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toContain('not all bifrost pods are ready');
  });

  test('answers 409 when fewer pods exist than the Deployment wants', async () => {
    h.cluster.removePod('bifrost-b');
    expect((await h.post(syncRequest())).statusCode).toBe(409);
  });

  test('answers 409 after a rollout that did not finish, although all pods are Ready', async () => {
    h.cluster.rolloutStuck = true;
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.status()).phase).toBe('failed');
    h.cluster.requests.length = 0;

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toContain('rollout is not complete');
    expect(h.cluster.requests).toHaveLength(0);
  });

  test('answers 409 while an old pod is still around and the Deployment reports an unfinished update', async () => {
    h.cluster.rolloutBlocked = true;

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(409);
    expect(h.cluster.requests).toHaveLength(0);
    expect((await h.status()).phase).toBe('idle');
  });

  test('accepts a new sync once the rollout is complete again', async () => {
    h.cluster.rolloutBlocked = true;
    expect((await h.post(syncRequest())).statusCode).toBe(409);

    h.cluster.rolloutBlocked = false;

    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
  });

  test('answers 409 and saves no state when the Deployment is scaled to zero', async () => {
    await h.close();
    h = await createHarness({ replicas: 0 });

    for (let i = 0; i < 2; i++) {
      const response = await h.post(syncRequest());

      expect(response.statusCode).toBe(409);
      expect(response.json().error).toContain('no bifrost pod');
    }
    expect(h.store.state.phase).toBe('idle');
    expect(h.cluster.patches).toHaveLength(0);
  });

  test('exits when the first state save committed but its response was lost, and recover() finishes the run', async () => {
    const original = h.store.write.bind(h.store);
    let first = true;
    h.store.write = async (state, version) => {
      const written = await original(state, version);
      if (first) {
        first = false;
        throw new Error('timeout');
      }
      return written;
    };

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(500);
    expect(h.fatalErrors).toHaveLength(1);
    expect(h.store.state.phase).toBe('syncing');
    expect(h.logs.some((l) => l.level === 'error' && l.msg.includes('exiting'))).toBe(true);

    // The next process starts, finds `syncing` and restarts all pods.
    h.store.write = original;
    const next = h.makeOrchestrator();
    await next.recover();
    await next.whenIdle();

    expect(h.store.state.phase).toBe('failed');
    expect(h.store.state.lastRun?.note).toContain('restarted during syncing');
    expect(h.cluster.patches).toHaveLength(1);
  });

  test('exits when the first state save fails without committing', async () => {
    h.store.write = () => Promise.reject(new Error('etcd unavailable'));

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(500);
    expect(h.fatalErrors).toHaveLength(1);
    expect(h.store.state.phase).toBe('idle');
  });

  test('a lost lock is a 409 and does not exit', async () => {
    const original = h.store.write.bind(h.store);
    h.store.write = async (state, version) => original(state, `${version}-stale`);

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(409);
    expect(h.fatalErrors).toHaveLength(0);
  });
});

describe('pods that existed when the last write ended', () => {
  const rejected = () => new KubeError(403, 'PATCH', '/deployments/bifrost');
  // A 403 is not retried, so one failure ends the run `failed`.
  const patchFails = () => {
    h.cluster.restartFailures = [rejected()];
  };

  test('a rejected restart patch blocks the next sync, because the old pods are still Ready', async () => {
    const oldPods = h.cluster.uids();
    patchFails();
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.status()).phase).toBe('failed');
    expect(h.store.state.podsAtLastWrite).toEqual(oldPods);
    h.cluster.requests.length = 0;

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toContain('older than the last write');
    expect(response.json().stalePods).toEqual(['bifrost-a', 'bifrost-b']);
    expect(h.cluster.requests).toHaveLength(0);
  });

  test('a pod that was already running when the writes ended stays blocked, however old or new it looks', async () => {
    // The case a timestamp cannot tell: a pod that started in the same second as the end of the writes.
    // Its UID is in the list, so it is stale. No clock is involved.
    patchFails();
    await h.post(syncRequest());
    await h.runToEnd();

    expect((await h.post(syncRequest())).statusCode).toBe(409);
    expect(h.store.state.podsAtLastWrite).toHaveLength(2);
  });

  test('a restart by hand lifts the block without a call to the service', async () => {
    patchFails();
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.post(syncRequest())).statusCode).toBe(409);

    await h.cluster.replaceAllPods();
    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
  });

  test('one pod that was not restarted is enough to block, and it is named', async () => {
    patchFails();
    await h.post(syncRequest());
    await h.runToEnd();
    await h.cluster.replaceOnePod('bifrost-a');

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(409);
    expect(response.json().stalePods).toEqual(['bifrost-b']);
  });

  test('an old pod that is still shutting down blocks, too (by the readiness check, which comes first)', async () => {
    patchFails();
    await h.post(syncRequest());
    await h.runToEnd();
    await h.cluster.replaceAllPods();
    // The old pod is replaced but still listed while it terminates.
    h.cluster.keepAsTerminating(h.store.state.podsAtLastWrite![0]!);

    const response = await h.post(syncRequest());

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toContain('not all bifrost pods are ready');
  });

  test('a hung rollout blocks, too, and a finished one lifts the block', async () => {
    h.cluster.rolloutStuck = true;
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.post(syncRequest())).statusCode).toBe(409);

    h.cluster.rolloutStuck = false;
    await h.cluster.replaceAllPods();

    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
  });

  test('a successful run leaves new pods behind, so the next sync starts', async () => {
    const oldPods = h.cluster.uids();
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
    expect(h.store.state.podsAtLastWrite).toEqual(oldPods);
    expect(h.cluster.uids().some((uid) => oldPods.includes(uid))).toBe(false);

    // A different hash: the same one would be skipped before the pods are looked at.
    const response = await h.post(syncRequest({ contentHash: 'hash-next' }));

    expect(response.statusCode).toBe(202);
    await h.runToEnd();
  });

  test('before the first run there is no list and every pod is accepted', async () => {
    expect(h.store.state.podsAtLastWrite).toBeUndefined();

    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
  });

  test('a crash during the sync stores the pods, so they block afterwards', async () => {
    const oldPods = h.cluster.uids();
    h.store.state = {
      phase: 'syncing',
      run: { id: 'run-1', startedAt: new Date().toISOString(), step: 'sync' },
    };
    patchFails();
    const orchestrator = h.makeOrchestrator();

    await orchestrator.recover();
    await orchestrator.whenIdle();

    expect(h.store.state.podsAtLastWrite).toEqual(oldPods);
    expect((await h.post(syncRequest())).statusCode).toBe(409);
  });

  test('an unexpected error in a run stores the pods, too', async () => {
    const oldPods = h.cluster.uids();
    h.cluster.faults = [failWritesOn('pd')];
    const original = h.store.write.bind(h.store);
    // The sync fails, and saving the `rolling_back` phase fails as well: the run throws and abort() takes over.
    h.store.write = (state, version) =>
      state.phase === 'rolling_back'
        ? Promise.reject(new Error('etcd unavailable'))
        : original(state, version);
    patchFails();

    await h.post(syncRequest());
    await h.runToEnd();

    expect(h.logs.some((l) => l.msg === 'run failed unexpectedly')).toBe(true);
    expect(h.store.state.podsAtLastWrite).toEqual(oldPods);
    expect((await h.post(syncRequest())).statusCode).toBe(409);
  });

  test('a pod that is not Ready when the writes end is stored too, so it cannot escape the block', async () => {
    const notReady = h.cluster.uids()[1]!;
    // The pod drops out of Ready while the sync writes, for example because it is restarting.
    h.cluster.faults = [
      () => {
        h.cluster.setReady('bifrost-b', false);
        return false;
      },
    ];
    patchFails();

    await h.post(syncRequest());
    await h.runToEnd();

    expect(h.store.state.podsAtLastWrite).toContain(notReady);
  });

  test('the list is also stored after a rollback', async () => {
    const oldPods = h.cluster.uids();
    h.cluster.faults = [failWritesOn('pd')];
    await h.post(syncRequest());
    await h.runToEnd();

    expect((await h.status()).lastRun?.result).toBe('rolled_back');
    expect(h.store.state.podsAtLastWrite).toEqual(oldPods);
  });

  test('the list holds only identifiers, no names, addresses or keys', async () => {
    await h.post(syncRequest());
    await h.runToEnd();

    const stored = JSON.stringify(h.store.state);
    expect(stored).not.toContain('127.0.0.1');
    for (const secret of Object.values(SECRET)) expect(stored).not.toContain(secret);
  });
});

describe('restart patch retries', () => {
  const unavailable = () => new KubeError(503, 'PATCH', '/deployments/bifrost');

  test('a patch that fails twice and then works does not fail the run', async () => {
    h.cluster.restartFailures = [unavailable(), unavailable()];

    await h.post(syncRequest());
    await h.runToEnd();

    expect(h.cluster.restartCalls).toBe(3);
    expect((await h.status()).lastRun?.result).toBe('ok');
    expect(h.logs.filter((l) => l.msg === 'restart patch failed, retrying')).toHaveLength(2);
  });

  test('a patch that fails three times ends the run failed with the reason', async () => {
    h.cluster.restartFailures = [unavailable(), unavailable(), unavailable()];

    await h.post(syncRequest());
    await h.runToEnd();

    expect(h.cluster.restartCalls).toBe(3);
    const status = await h.status();
    expect(status.phase).toBe('failed');
    expect(status.lastRun?.note).toContain('kube PATCH /deployments/bifrost -> 503');
  });

  test('a 403 is not retried, because it will not pass', async () => {
    h.cluster.restartFailures = [new KubeError(403, 'PATCH', '/deployments/bifrost')];

    await h.post(syncRequest());
    await h.runToEnd();

    expect(h.cluster.restartCalls).toBe(1);
    expect((await h.status()).lastRun?.note).toContain('403');
  });

  test('a network error is retried', async () => {
    h.cluster.restartFailures = [new Error('fetch failed')];

    await h.post(syncRequest());
    await h.runToEnd();

    expect(h.cluster.restartCalls).toBe(2);
    expect((await h.status()).lastRun?.result).toBe('ok');
  });

  test('the retries do not log the request or any key', async () => {
    h.cluster.restartFailures = [unavailable(), unavailable()];
    await h.post(syncRequest());
    await h.runToEnd();

    const output = JSON.stringify(h.logs);
    for (const secret of Object.values(SECRET)) expect(output).not.toContain(secret);
  });
});

describe('endpoints that were removed', () => {
  test('POST /v1/resume and POST /v1/restart-all do not exist', async () => {
    for (const url of ['/v1/resume', '/v1/restart-all']) {
      const response = await h.app.inject({ method: 'POST', url, headers: h.auth });
      expect(response.statusCode).toBe(404);
    }
  });
});

describe('crash recovery', () => {
  const run = (step: string, extra: Partial<NonNullable<State['run']>> = {}) => ({
    id: 'run-1',
    startedAt: new Date().toISOString(),
    step,
    contentHash: 'hash-target',
    ...extra,
  });

  test.each(['syncing', 'rolling_back'] as const)(
    '%s becomes failed and all pods restart',
    async (phase) => {
      h.store.state = { phase, run: run(phase) };
      const orchestrator = h.makeOrchestrator();

      await orchestrator.recover();
      await orchestrator.whenIdle();

      expect(h.store.state.phase).toBe('failed');
      expect(h.store.state.lastRun?.result).toBe('failed');
      expect(h.store.state.lastRun?.note).toContain(`restarted during ${phase}`);
      expect(h.store.state.lastSyncedHash).toBeUndefined();
      expect(h.cluster.patches).toHaveLength(1);
    },
  );

  test('restarting waits for the running rollout and does not patch again', async () => {
    const restartedAt = '2026-11-25T08:00:00.000Z';
    await h.cluster.restart(restartedAt);
    h.store.state = {
      phase: 'restarting',
      run: run('rollout', {
        restartedAt,
        outcome: { result: 'ok', errors: [], rollbackErrors: [] },
      }),
    };
    const orchestrator = h.makeOrchestrator();

    await orchestrator.recover();
    await orchestrator.whenIdle();

    expect(h.cluster.patches).toEqual([restartedAt]);
    expect(h.store.state.phase).toBe('idle');
    expect(h.store.state.lastRun?.result).toBe('ok');
    expect(h.store.state.lastSyncedHash).toBe('hash-target');
  });

  test('restarting before the patch patches once with the persisted value', async () => {
    const restartedAt = '2026-11-25T08:00:00.000Z';
    h.store.state = {
      phase: 'restarting',
      run: run('rollout', {
        restartedAt,
        outcome: { result: 'rolled_back', errors: [], rollbackErrors: [] },
      }),
    };
    const orchestrator = h.makeOrchestrator();

    await orchestrator.recover();
    await orchestrator.whenIdle();

    expect(h.cluster.patches).toEqual([restartedAt]);
    expect(h.store.state.lastRun?.result).toBe('rolled_back');
  });

  test('keeps the rollback result across a crash during the rollout', async () => {
    h.cluster.faults = [failWritesOn('pd')];
    const original = h.store.write.bind(h.store);
    let crashed = false;
    h.store.write = async (state, version) => {
      const written = await original(state, version);
      if (!crashed && state.phase === 'restarting') {
        crashed = true;
        throw new Error('process died');
      }
      return written;
    };
    await h.post(syncRequest());
    await h.runToEnd();
    expect(crashed).toBe(true);
    expect(h.store.state.phase).toBe('restarting');

    h.store.write = original;
    const orchestrator = h.makeOrchestrator();
    await orchestrator.recover();
    await orchestrator.whenIdle();

    expect(h.store.state.lastRun?.result).toBe('rolled_back');
    expect(h.store.state.lastRun?.errors[0]?.provider).toBe('pd');
  });

  test.each(['syncing', 'rolling_back'] as const)(
    'a state that cannot be saved while recovering %s makes recover() reject',
    async (phase) => {
      h.store.state = { phase, run: run(phase) };
      h.store.write = () => Promise.reject(new Error('etcd unavailable'));

      await expect(h.makeOrchestrator().recover()).rejects.toThrow('etcd unavailable');
      expect(h.cluster.patches).toHaveLength(0);
    },
  );

  test('a state that cannot be saved at the end of a recovered rollout exits the process', async () => {
    const restartedAt = '2026-11-25T08:00:00.000Z';
    h.store.state = {
      phase: 'restarting',
      run: run('rollout', {
        restartedAt,
        outcome: { result: 'ok', errors: [], rollbackErrors: [] },
      }),
    };
    h.store.write = () => Promise.reject(new Error('etcd unavailable'));
    const orchestrator = h.makeOrchestrator();

    await orchestrator.recover();
    await orchestrator.whenIdle();

    expect(h.fatalErrors).toHaveLength(1);
    expect(h.logs.some((l) => l.level === 'error' && l.msg.includes('exiting'))).toBe(true);
  });

  test('a state that cannot be saved at the end of a run exits and does not patch a second time', async () => {
    const original = h.store.write.bind(h.store);
    h.store.write = (state, version) =>
      state.phase === 'idle' || state.phase === 'failed'
        ? Promise.reject(new Error('etcd unavailable'))
        : original(state, version);

    await h.post(syncRequest());
    await h.runToEnd();

    expect(h.fatalErrors).toHaveLength(1);
    expect(h.cluster.patches).toHaveLength(1);
    expect(h.store.state.phase).toBe('restarting');
  });

  test('leaves idle and failed states untouched', async () => {
    h.store.state = { phase: 'idle', lastSyncedHash: 'x' };
    await h.makeOrchestrator().recover();
    expect(h.store.state).toEqual({ phase: 'idle', lastSyncedHash: 'x' });
    expect(h.cluster.patches).toHaveLength(0);
  });

  test('an unexpected error during the sync restarts all pods and ends failed', async () => {
    h.cluster.setReady('bifrost-a', true);
    const original = h.cluster.podByName('bifrost-a');
    await original.close();
    await h.post(syncRequest());
    await h.runToEnd();

    expect((await h.status()).lastRun?.result).toBe('failed');
    expect(h.cluster.patches).toHaveLength(1);
  });
});

describe('logging', () => {
  test('logs neither provider keys nor tokens nor the admin password', async () => {
    h.cluster.faults = [failWritesOn('pd')];
    await h.post(syncRequest());
    await h.runToEnd();
    h.cluster.faults = [(r) => r.method !== 'GET'];
    await h.post(syncRequest());
    await h.runToEnd();
    await h.app.inject({
      method: 'POST',
      url: '/v1/syncs',
      headers: h.auth,
      payload: '{"x": "sk-test-leak',
    });

    const output = JSON.stringify(h.logs);
    for (const secret of [
      ...Object.values(SECRET),
      'test-token-0123456789',
      'admin-test-password',
    ]) {
      expect(output).not.toContain(secret);
    }
    expect(h.logs.length).toBeGreaterThan(0);
  });

  test('the sync keys of the test data are never real values', () => {
    expect(keyOf('k', SECRET.a1).value).toMatch(/^sk-test-/);
  });
});
