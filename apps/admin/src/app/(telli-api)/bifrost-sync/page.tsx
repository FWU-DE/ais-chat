import { notFound } from 'next/navigation';

import { requireAdminAuth } from '@/auth/requireAdminAuth';
import { env } from '@/consts/env';
import { getBifrostSyncStatus } from '@/services/bifrost-sync-service';

import { BifrostSyncPanel } from './BifrostSyncPanel';

export default async function BifrostSyncPage() {
  if (!env.bifrostSyncUrl) notFound();
  await requireAdminAuth();

  return <BifrostSyncPanel status={await getBifrostSyncStatus()} />;
}
