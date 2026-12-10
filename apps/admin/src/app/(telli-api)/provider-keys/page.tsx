import { env } from '@/consts/env';

import { getProviderKeysAction } from './actions';
import { BifrostSyncPanel } from './BifrostSyncPanel';
import { ProviderKeyListView } from './ProviderKeyListView';

export default async function ProviderKeysPage() {
  const result = await getProviderKeysAction();
  if (!result.success) throw new Error(result.error.message);
  return (
    <div className="flex flex-col gap-4">
      {env.bifrostSyncUrl && <BifrostSyncPanel />}
      <ProviderKeyListView providerKeys={result.value} />
    </div>
  );
}
