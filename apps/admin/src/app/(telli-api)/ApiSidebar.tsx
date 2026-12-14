import { ArrowsClockwiseIcon } from '@phosphor-icons/react/ssr';
import { Suspense } from 'react';

import { auth } from '@/auth';
import { ADMIN_ROLE } from '@/auth/roles';
import { Sidebar, SidebarItem } from '@/components/navigation/Sidebar';
import { env } from '@/consts/env';
import { ROUTES } from '@/consts/routes';
import { getBifrostSyncStatus } from '@/services/bifrost-sync-service';

export async function ApiSidebar() {
  const session = env.bifrostSyncUrl ? await auth() : null;
  const showSync = session?.adminRole === ADMIN_ROLE;
  return (
    <Sidebar>
      <SidebarItem label="Modelle" href={ROUTES.api.llms} />
      <SidebarItem label="Provider-Keys" href={ROUTES.api.providerKeys} />
      {showSync && (
        <SidebarItem label="Bifrost-Synchronisierung" href={ROUTES.api.bifrostSync}>
          <Suspense fallback={null}>
            <BifrostSyncIndicator />
          </Suspense>
        </SidebarItem>
      )}
      <SidebarItem label="Projekte" href={ROUTES.api.projects} />
    </Sidebar>
  );
}

async function BifrostSyncIndicator() {
  const status = await getBifrostSyncStatus();
  if (status?.configuration !== 'needs-sync') return null;

  return (
    <>
      <ArrowsClockwiseIcon aria-hidden="true" data-icon="inline-end" />
      <span className="sr-only">Synchronisierung erforderlich</span>
    </>
  );
}
