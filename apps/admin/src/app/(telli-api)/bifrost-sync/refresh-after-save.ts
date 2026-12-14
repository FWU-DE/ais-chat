import { refresh } from 'next/cache';

import { env } from '@/consts/env';

export function refreshAfterBifrostConfigSave<T extends { success: boolean }>(result: T): T {
  if (result.success && env.bifrostSyncUrl) refresh();
  return result;
}
