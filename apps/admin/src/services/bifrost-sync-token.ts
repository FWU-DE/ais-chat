import { readFile } from 'node:fs/promises';

import { env } from '@/consts/env';

export async function readBifrostSyncToken(): Promise<string | undefined> {
  if (!env.bifrostSyncTokenFile) return env.bifrostSyncToken;
  // Read per request so Kubernetes token rotation takes effect without an admin restart.
  return (await readFile(env.bifrostSyncTokenFile, 'utf8')).trim() || undefined;
}
