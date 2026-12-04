import { requireAdminAuth } from '@/auth/requireAdminAuth';
import TwoColumnLayout from '@/components/layout/TwoColumnLayout';

import { AdminAppSidebar } from '../../AdminAppSidebar';
import UserPermissionsEditorView from '../UserPermissionsEditorView';

export const dynamic = 'force-dynamic';

export default async function NewUserPermissionsPage() {
  await requireAdminAuth();

  return <TwoColumnLayout sidebar={<AdminAppSidebar />} page={<UserPermissionsEditorView />} />;
}
