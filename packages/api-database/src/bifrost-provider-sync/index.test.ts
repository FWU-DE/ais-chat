import { expect, test, vi } from 'vitest';

import { syncBifrostProviders } from './index';

vi.mock('../functions', () => ({ dbGetAllProviderKeysWithModels: vi.fn() }));
vi.mock('./provider-config-builder', () => ({
  buildBifrostProviderConfigs: () => [{ provider: 'openai', keys: [] }],
}));
vi.mock('@ais-chat/bifrost', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ais-chat/bifrost')>()),
  syncBifrostProvider: vi.fn().mockRejectedValue(new Error('secret-upstream-detail')),
}));

test('does not forward upstream errors to the legacy sync logger', async () => {
  const logger = { error: vi.fn() };
  await expect(
    syncBifrostProviders([], { bifrostAdminUrl: 'http://bifrost.test', logger }),
  ).rejects.toThrow();
  expect(logger.error).toHaveBeenCalled();
  expect(JSON.stringify(logger.error.mock.calls)).not.toContain('secret-upstream-detail');
  expect(logger.error.mock.calls.every((call) => call[1] === undefined)).toBe(true);
});
