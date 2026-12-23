import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { KubeError } from './kube-client';
import { createHarness, type Harness, SECRET, syncRequest, targetProviders } from './test/harness';

function rotatedProviderRequest() {
  const providers = targetProviders();
  providers[0]!.keys[0]!.value = SECRET.a1;
  return syncRequest({ providers });
}

let h: Harness;

beforeEach(async () => {
  h = await createHarness();
});
afterEach(() => h.close());

describe('sync', () => {
  test('syncs on one pod, restarts all pods and records the synced configuration', async () => {
    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).lastRun?.result).toBe('ok');
    expect(h.orchestrator.check(syncRequest().providers).configuration).toBe('synced');
    expect(h.sync).toHaveBeenCalledExactlyOnceWith(
      { baseUrl: 'http://bifrost-a:8080', username: 'admin', password: 'admin-test-password' },
      syncRequest().providers,
    );
    expect(h.cluster.patches).toHaveLength(1);
    expect(h.cluster.instances.map((pod) => pod.name)).toEqual(['bifrost-c', 'bifrost-d']);
  });

  test('the steps follow the phases', async () => {
    const writing = Promise.withResolvers<[]>();
    const rollingOut = Promise.withResolvers<void>();
    h.sync.mockReturnValue(writing.promise);
    h.cluster.waitForRollout = () => rollingOut.promise;
    await h.post(syncRequest());
    expect(await h.status()).toMatchObject({ phase: 'syncing', run: { step: 'sync' } });
    writing.resolve([]);
    await expect
      .poll(() => h.status())
      .toMatchObject({ phase: 'restarting', run: { step: 'rollout' } });
    rollingOut.resolve();
    await h.runToEnd();
    expect((await h.status()).phase).toBe('idle');
  });

  test('partial failure ends failed and restarts all pods without rollback', async () => {
    h.sync.mockResolvedValueOnce([
      { provider: 'pd', step: 'provider', message: 'Bifrost responded with HTTP 500' },
    ]);
    await h.post(syncRequest());
    await h.runToEnd();
    const status = await h.status();
    expect(status.phase).toBe('failed');
    expect(status.lastRun?.errors).toEqual([
      { provider: 'pd', step: 'provider', message: 'Bifrost responded with HTTP 500' },
    ]);
    expect(h.sync).toHaveBeenCalledTimes(1);
    expect(h.cluster.patches).toHaveLength(1);
    expect(h.logs.some((line) => line.level === 'error' && line.msg === 'run failed')).toBe(true);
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
    h.sync.mockClear();
    expect((await h.post(syncRequest())).statusCode).toBe(409);
    expect(h.sync).not.toHaveBeenCalled();
  });
});

describe('single-pod and local sync', () => {
  const singlePod = async (restartPods = true) => {
    await h.close();
    h = await createHarness({ replicas: 1, restartPods });
  };

  test('successful single-pod sync skips restart and allows subsequent writes', async () => {
    await singlePod();
    await h.post(syncRequest());
    await h.runToEnd();
    expect(h.orchestrator.check(syncRequest().providers).configuration).toBe('synced');
    expect(h.cluster.patches).toHaveLength(0);
    expect((await h.post(rotatedProviderRequest())).statusCode).toBe(202);
    await h.runToEnd();
    expect(h.sync).toHaveBeenCalledTimes(2);
    expect(h.cluster.patches).toHaveLength(0);
  });

  test('a failed single-pod write still restarts in Kubernetes mode', async () => {
    await singlePod();
    h.sync.mockRejectedValue(new Error('write failed'));
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.status()).phase).toBe('failed');
    expect(h.cluster.patches).toHaveLength(1);
  });

  test.each(['scaling', 'replacement', 'not-ready'] as const)(
    'restarts when %s changes the single-pod precondition during writes',
    async (change) => {
      await singlePod();
      h.sync.mockImplementation(() => {
        if (change === 'scaling') h.cluster.replicas = 2;
        else if (change === 'replacement') h.cluster.replaceOnePod('bifrost-a');
        else h.cluster.setReady('bifrost-a', false);
        return Promise.resolve([]);
      });
      await h.post(syncRequest());
      await h.runToEnd();
      expect(h.cluster.patches).toHaveLength(1);
    },
  );

  test('local failures never restart and can be retried', async () => {
    await singlePod(false);
    h.sync.mockRejectedValueOnce(new Error('write failed'));
    await h.post(syncRequest());
    await h.runToEnd();
    expect((await h.status()).phase).toBe('failed');
    expect(h.cluster.patches).toHaveLength(0);
    expect((await h.post(syncRequest())).statusCode).toBe(202);
    await h.runToEnd();
    expect((await h.status()).phase).toBe('idle');
    expect(h.cluster.patches).toHaveLength(0);
  });
});

describe('hash and preconditions', () => {
  test('the same config in a different order skips writes, state changes and restarts', async () => {
    await h.post(syncRequest());
    await h.runToEnd();
    const before = await h.status();
    h.sync.mockClear();
    h.cluster.setReady('bifrost-d', false);
    h.cluster.rolloutBlocked = true;
    const response = await h.post(syncRequest({ providers: targetProviders().reverse() }));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ unchanged: true });
    expect(h.sync).not.toHaveBeenCalled();
    expect(h.cluster.patches).toHaveLength(1);
    expect(await h.status()).toEqual(before);
  });

  test('a credential change starts another sync', async () => {
    await h.post(syncRequest());
    await h.runToEnd();
    const rotated = rotatedProviderRequest();
    expect((await h.post(rotated)).statusCode).toBe(202);
    await h.runToEnd();
    expect(h.orchestrator.check(rotated.providers).configuration).toBe('synced');
    expect(h.orchestrator.check(syncRequest().providers).configuration).toBe('needs-sync');
  });

  test('failed never skips even when the hash matches an earlier success', async () => {
    await h.post(syncRequest());
    await h.runToEnd();
    h.cluster.restartFailures = [new KubeError(403, 'PATCH', '/deployments/bifrost')];
    await h.post(rotatedProviderRequest());
    await h.runToEnd();
    const restartedAfterRunId = (await h.status()).lastRun!.id;
    h.cluster.replaceAllPods();
    expect((await h.post(syncRequest({ restartedAfterRunId }))).statusCode).toBe(202);
    await h.runToEnd();
  });

  test('lets only one parallel start through', async () => {
    const writing = Promise.withResolvers<[]>();
    h.sync.mockReturnValue(writing.promise);
    const responses = await Promise.all(Array.from({ length: 6 }, () => h.post(syncRequest())));
    writing.resolve([]);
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
    expect(h.sync).not.toHaveBeenCalled();
  });

  test('rejects fewer pods than the Deployment wants', async () => {
    h.cluster.removePod('bifrost-b');
    expect((await h.post(syncRequest())).statusCode).toBe(409);
  });

  test('rejects a Deployment scaled to zero without starting a run', async () => {
    await h.close();
    h = await createHarness({ replicas: 0 });
    expect((await h.post(syncRequest())).statusCode).toBe(409);
    expect((await h.status()).phase).toBe('idle');
  });

  test('a rejected patch blocks writes through ready pods until the current failure is confirmed', async () => {
    h.cluster.restartFailures = [new KubeError(403, 'PATCH', '/deployments/bifrost')];
    await h.post(syncRequest());
    await h.runToEnd();
    const { lastRun } = await h.status();
    expect(lastRun?.note).toContain('restart Bifrost before retrying');
    const runId = lastRun!.id;
    for (const request of [
      syncRequest(),
      syncRequest({ restartedAfterRunId: crypto.randomUUID() }),
    ]) {
      const response = await h.post(request);
      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ rolloutFailureRunId: runId });
    }
    expect(h.sync).toHaveBeenCalledTimes(1);

    h.cluster.replaceAllPods();
    expect((await h.post(syncRequest({ restartedAfterRunId: runId }))).statusCode).toBe(202);
    await h.runToEnd();
  });
});

describe('restart retries', () => {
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
    await h.post(rotatedProviderRequest());
    await h.runToEnd();
    expect(h.cluster.restartCalls).toBe(4);
    expect((await h.status()).lastRun?.note).toContain('403');
  });
});

test('logs and status contain no keys, tokens, passwords or upstream response bodies', async () => {
  h.sync.mockRejectedValue(new Error(`boom ${SECRET.a1}`));
  await h.post(syncRequest());
  await h.runToEnd();
  const output = JSON.stringify({ logs: h.logs, status: await h.status() });
  for (const secret of [
    ...Object.values(SECRET),
    'test-token-0123456789',
    'admin-test-password',
    'boom',
  ]) {
    expect(output).not.toContain(secret);
  }
});
