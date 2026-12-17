import type { ReactNode } from 'react';

import { requireAdminAuth } from '@/auth/requireAdminAuth';
import TwoColumnLayout from '@/components/layout/TwoColumnLayout';

import { ApiSidebar } from './ApiSidebar';

export default async function ApiLayout({ children }: { children: ReactNode }) {
  await requireAdminAuth();
  return <TwoColumnLayout sidebar={<ApiSidebar />} page={children} />;
}
