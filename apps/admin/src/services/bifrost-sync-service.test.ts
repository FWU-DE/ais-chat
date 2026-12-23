import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { getBifrostSyncStatus, startBifrostSync } from './bifrost-sync-service';
import { readBifrostSyncToken } from './bifrost-sync-token';

vi.mock('./bifrost-sync-token', () => ({ readBifrostSyncToken: vi.fn() }));

vi.mock('@/consts/env', () => ({
  env: { bifrostSyncUrl: 'http://localhost:8090', bifrostSyncToken: 'dummy-test-token' },
}));
vi.mock('@ais-chat/api-database', () => ({ dbGetAllProviderKeysWithModels: () => [] }));
vi.mock('@ais-chat/api-database/bifrost-provider-sync', () => ({
  buildBifrostProviderConfigs: () => [],
}));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock.mockReset());
  vi.mocked(readBifrostSyncToken).mockReset().mockResolvedValue('dummy-test-token');
});
afterEach(() => vi.unstubAllGlobals());

it.each(['unknown', 'synced', 'needs-sync'] as const)(
  'uses the service configuration result %s without comparing hashes',
  async (configuration) => {
    fetchMock.mockResolvedValueOnce(Response.json({ phase: 'idle', configuration }));
    expect(await getBifrostSyncStatus()).toMatchObject({ phase: 'idle', configuration });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, request] = fetchMock.mock.lastCall!;
    expect(url).toEqual(new URL('http://localhost:8090/v1/syncs/check'));
    expect(request).toMatchObject({
      method: 'POST',
      headers: { Authorization: 'Bearer dummy-test-token' },
    });
    expect(JSON.parse(String(request?.body))).toEqual({ providers: [] });
  },
);

it.each([
  () => Response.json({ error: 'not found' }, { status: 404 }),
  () => Response.json({ phase: 'idle' }),
  () => Response.json({ phase: 'idle', configuration: 'invalid' }),
  () => new Response('not JSON'),
])('keeps the status unavailable when the check response is unusable', async (response) => {
  fetchMock.mockResolvedValueOnce(response());
  expect(await getBifrostSyncStatus()).toBeNull();
});

it('keeps the status unavailable when the check request fails', async () => {
  fetchMock.mockRejectedValueOnce(new Error('request failed'));
  expect(await getBifrostSyncStatus()).toBeNull();
});

it('does not submit an empty provider list until confirmed', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ phase: 'idle' }));
  expect(await startBifrostSync({})).toEqual({ kind: 'confirm-empty' });
  expect(fetchMock).toHaveBeenCalledTimes(1);

  fetchMock.mockResolvedValueOnce(Response.json({ phase: 'idle' }));
  fetchMock.mockResolvedValueOnce(Response.json({ runId: 'test-run' }, { status: 202 }));
  expect(await startBifrostSync({ emptyProviders: true })).toEqual({ kind: 'started' });
  const [url, request] = fetchMock.mock.lastCall!;
  expect(url).toEqual(new URL('http://localhost:8090/v1/syncs'));
  expect(request?.method).toBe('POST');
  expect(JSON.parse(String(request?.body))).toEqual({
    providers: [],
  });
});

it('reports unavailable when the sync POST authentication fails after a successful status read', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ phase: 'idle' }));
  fetchMock.mockResolvedValueOnce(
    Response.json({ error: 'authentication unavailable' }, { status: 503 }),
  );
  expect(await startBifrostSync({ emptyProviders: true })).toEqual({ kind: 'unavailable' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it.each(['empty', 'unreadable'] as const)(
  'reports unavailable without sending the POST when its token is %s',
  async (failure) => {
    fetchMock.mockResolvedValueOnce(Response.json({ phase: 'idle' }));
    const readToken = vi.mocked(readBifrostSyncToken);
    readToken.mockResolvedValueOnce('dummy-test-token');
    if (failure === 'empty') readToken.mockResolvedValueOnce(undefined);
    else readToken.mockRejectedValueOnce(new Error('token file unavailable'));

    expect(await startBifrostSync({ emptyProviders: true })).toEqual({ kind: 'unavailable' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('GET');
  },
);

it('keeps the outcome unknown when the POST fails during the network request', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ phase: 'idle' }));
  fetchMock.mockRejectedValueOnce(new Error('connection lost'));
  expect(await startBifrostSync({ emptyProviders: true })).toEqual({ kind: 'unknown' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('POST');
});

it('requires confirmation for the current failed rollout even if an older one was confirmed', async () => {
  const runId = 'eb428af3-9004-4f49-aa32-59802afae215';
  const failedStatus = () =>
    Response.json({
      phase: 'failed',
      lastRun: {
        id: runId,
        finishedAt: '2026-01-01T00:00:00.000Z',
        result: 'failed',
        errors: [],
        note: 'rollout: test failure',
      },
    });
  fetchMock.mockResolvedValueOnce(failedStatus());
  expect(
    await startBifrostSync({
      restartedAfterRunId: '2bf22198-d8c3-4cba-ad4e-beee7fd1cd19',
      emptyProviders: true,
    }),
  ).toEqual({ kind: 'confirm-restart', runId });
  expect(fetchMock).toHaveBeenCalledTimes(1);

  fetchMock.mockResolvedValueOnce(failedStatus());
  expect(await startBifrostSync({ restartedAfterRunId: runId })).toEqual({ kind: 'confirm-empty' });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('asks for confirmation when a rollout fails between the status check and the POST', async () => {
  const runId = 'eb428af3-9004-4f49-aa32-59802afae215';
  fetchMock.mockResolvedValueOnce(Response.json({ phase: 'idle' }));
  fetchMock.mockResolvedValueOnce(Response.json({ rolloutFailureRunId: runId }, { status: 409 }));
  expect(await startBifrostSync({ emptyProviders: true })).toEqual({
    kind: 'confirm-restart',
    runId,
  });

  fetchMock.mockResolvedValueOnce(
    Response.json({
      phase: 'failed',
      lastRun: {
        id: runId,
        finishedAt: '2026-01-01T00:00:00.000Z',
        result: 'failed',
        errors: [],
        note: 'rollout: test failure',
      },
    }),
  );
  fetchMock.mockResolvedValueOnce(Response.json({ runId: 'test-run' }, { status: 202 }));
  expect(await startBifrostSync({ emptyProviders: true, restartedAfterRunId: runId })).toEqual({
    kind: 'started',
  });
  expect(JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body))).toEqual({
    providers: [],
    restartedAfterRunId: runId,
  });
});
