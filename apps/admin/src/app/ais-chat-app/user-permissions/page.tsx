import { requireAdminAuth } from '@/auth/requireAdminAuth';
import TwoColumnLayout from '@/components/layout/TwoColumnLayout';

import { AdminAppSidebar } from '../AdminAppSidebar';
import { getUserPermissionEntriesAction } from './actions';
import UserPermissionsListView from './UserPermissionsListView';

export const dynamic = 'force-dynamic';

export default async function UserPermissionsPage() {
  await requireAdminAuth();
  const result = await getUserPermissionEntriesAction();
  if (!result.success) throw new Error(result.error.message);

  return (
    <TwoColumnLayout
      sidebar={<AdminAppSidebar />}
      page={<UserPermissionsListView entries={result.value} />}
    />
  );
}
