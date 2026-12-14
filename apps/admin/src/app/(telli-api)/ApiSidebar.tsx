import { ArrowsClockwiseIcon } from '@phosphor-icons/react/ssr';

import { auth } from '@/auth';
import { ADMIN_ROLE } from '@/auth/roles';
import { Sidebar, SidebarItem } from '@/components/navigation/Sidebar';
import { env } from '@/consts/env';
import { ROUTES } from '@/consts/routes';
import { getBifrostSyncStatus } from '@/services/bifrost-sync-service';

export async function ApiSidebar() {
  const session = env.bifrostSyncUrl ? await auth() : null;
  const showSync = session?.adminRole === ADMIN_ROLE;
  const status = showSync ? await getBifrostSyncStatus() : null;
  return (
    <Sidebar>
      <SidebarItem label="Modelle" href={ROUTES.api.llms} />
      <SidebarItem label="Provider-Keys" href={ROUTES.api.providerKeys} />
      {showSync && (
        <SidebarItem label="Bifrost-Synchronisierung" href={ROUTES.api.bifrostSync}>
          {status?.configuration === 'needs-sync' && (
            <>
              <ArrowsClockwiseIcon aria-hidden="true" data-icon="inline-end" />
              <span className="sr-only">Synchronisierung erforderlich</span>
            </>
          )}
        </SidebarItem>
      )}
      <SidebarItem label="Projekte" href={ROUTES.api.projects} />
    </Sidebar>
  );
}
