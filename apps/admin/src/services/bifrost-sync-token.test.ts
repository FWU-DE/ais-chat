import { readFile } from 'node:fs/promises';

import { beforeEach, expect, it, vi } from 'vitest';

import { readBifrostSyncToken } from './bifrost-sync-token';

const testEnv = vi.hoisted(() => ({
  bifrostSyncTokenFile: '/var/run/bifrost-sync/token' as string | undefined,
  bifrostSyncToken: 'static-test-token',
}));

vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }));
vi.mock('@/consts/env', () => ({
  env: testEnv,
}));

beforeEach(() => {
  vi.mocked(readFile).mockReset();
  testEnv.bifrostSyncTokenFile = '/var/run/bifrost-sync/token';
});

it('rereads the projected token for each request to pick up rotation', async () => {
  vi.mocked(readFile)
    .mockResolvedValueOnce('first-token\n')
    .mockResolvedValueOnce('rotated-token\n');
  expect(await readBifrostSyncToken()).toBe('first-token');
  expect(await readBifrostSyncToken()).toBe('rotated-token');
  expect(readFile).toHaveBeenCalledTimes(2);
  expect(readFile).toHaveBeenCalledWith('/var/run/bifrost-sync/token', 'utf8');
});

it('does not fall back to the static token when the projected token cannot be read', async () => {
  vi.mocked(readFile).mockRejectedValueOnce(new Error('file unavailable'));
  await expect(readBifrostSyncToken()).rejects.toThrow('file unavailable');
});

it('does not fall back to the static token for an empty projected token', async () => {
  vi.mocked(readFile).mockResolvedValueOnce(' \n');
  expect(await readBifrostSyncToken()).toBeUndefined();
});

it('retains static authentication when no token file is configured', async () => {
  testEnv.bifrostSyncTokenFile = undefined;
  expect(await readBifrostSyncToken()).toBe('static-test-token');
  expect(readFile).not.toHaveBeenCalled();
});
