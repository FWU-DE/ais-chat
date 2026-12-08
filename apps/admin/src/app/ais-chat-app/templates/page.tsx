import { notFound } from 'next/navigation';
import z from 'zod';

import { requireAdminOrEditorAuth } from '@/auth/requireAdminAuth';
import TwoColumnLayout from '@/components/layout/TwoColumnLayout';

import { AdminAppSidebar } from '../AdminAppSidebar';
import TemplateListView from './TemplateListView';

export const dynamic = 'force-dynamic';

export default async function Page(props: PageProps<'/ais-chat-app/templates'>) {
  await requireAdminOrEditorAuth();

  const { userId } = await props.searchParams;
  if (userId !== undefined && !z.uuid().safeParse(userId).success) {
    notFound();
  }

  return (
    <TwoColumnLayout
      sidebar={<AdminAppSidebar />}
      page={<TemplateListView userId={userId as string | undefined} />}
    />
  );
}
