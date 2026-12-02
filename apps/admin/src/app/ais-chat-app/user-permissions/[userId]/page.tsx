import { notFound } from 'next/navigation';

import TwoColumnLayout from '@/components/layout/TwoColumnLayout';

import { AdminAppSidebar } from '../../AdminAppSidebar';
import { getUserPermissionEntryAction } from '../actions';
import UserPermissionsEditorView from '../UserPermissionsEditorView';

export const dynamic = 'force-dynamic';

export default async function UserPermissionsDetailPage(
  props: PageProps<'/ais-chat-app/user-permissions/[userId]'>,
) {
  const { userId } = await props.params;

  const result = await getUserPermissionEntryAction(userId);
  if (!result.success) {
    if (result.error.statusCode === 404 || result.error.statusCode === 400) notFound();
    throw new Error(result.error.message);
  }

  return (
    <TwoColumnLayout
      sidebar={<AdminAppSidebar />}
      page={<UserPermissionsEditorView key={userId} entry={result.value} />}
    />
  );
}
