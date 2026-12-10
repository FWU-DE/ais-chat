import { Button } from '@ui/components/button';
import Link from 'next/link';

import { env } from '@/consts/env';
import { ROUTES } from '@/consts/routes';

import { getLargeLanguageModelsAction } from './actions';
import { LargeLanguageModelListView } from './LargeLanguageModelListView';

export default async function LargeLanguageModelsPage() {
  const initialData = await getLargeLanguageModelsAction();
  return (
    <div className="flex flex-col gap-4">
      {env.bifrostSyncUrl && (
        <Button asChild variant="outline" className="self-start">
          <Link href={`${ROUTES.api.providerKeys}#bifrost-sync`}>Zur Bifrost-Synchronisierung</Link>
        </Button>
      )}
      <LargeLanguageModelListView initialData={initialData} />
    </div>
  );
}
