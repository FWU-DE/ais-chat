import { createHash } from 'node:crypto';

import type { BifrostProviderConfig } from '@ais-chat/api-database/bifrost-provider-sync/core';

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function hashProviderConfigs(providers: BifrostProviderConfig[]): string {
  const sorted = providers
    .map((provider) => ({
      ...provider,
      keys: provider.keys.toSorted((a, b) => compare(a.name, b.name)),
    }))
    .sort((a, b) => compare(a.provider, b.provider));

  const json = JSON.stringify(sorted, (_key, value: unknown) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => compare(a, b)));
  });
  return createHash('sha256').update(json).digest('hex');
}
