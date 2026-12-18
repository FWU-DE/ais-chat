import { createHash } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { syncAllBifrostProviders } from './bifrost-provider-sync';
import { db } from './db';
import { type LlmProviderKeySettings } from './llm-model';
import { LlmInsertModel, llmModelProviderKeyMappingTable, llmProviderKeyTable } from './schema';

export type SeedProviderKey = { provider: string; settings: LlmProviderKeySettings };
export type SeedModel = LlmInsertModel & { providerKey: SeedProviderKey };

export async function seedProviderKeysForModels(models: SeedModel[]): Promise<void> {
  const groupedModels = new Map<string, SeedModel[]>();
  for (const model of models) {
    const groupKey = stableStringify(getProviderKeyValues(model));
    groupedModels.set(groupKey, [...(groupedModels.get(groupKey) ?? []), model]);
  }

  for (const providerModels of groupedModels.values()) {
    const firstModel = providerModels[0];
    if (!firstModel) continue;
    const { provider, settings } = getProviderKeyValues(firstModel);
    // Preserve existing seeded key identities even though provider is no longer stored in settings.
    const name = `${provider}-${createHash('sha256')
      .update(stableStringify({ ...settings, provider }))
      .digest('hex')
      .slice(0, 8)}`;
    const [providerKey] = await db
      .insert(llmProviderKeyTable)
      .values({
        name,
        provider,
        settings,
      })
      .onConflictDoUpdate({
        target: llmProviderKeyTable.name,
        set: { provider, settings },
      })
      .returning();
    if (!providerKey) continue;

    for (const model of providerModels) {
      if (!model.id) continue;
      await db
        .delete(llmModelProviderKeyMappingTable)
        .where(
          and(
            eq(llmModelProviderKeyMappingTable.llmModelId, model.id),
            eq(llmModelProviderKeyMappingTable.providerKeyId, providerKey.id),
          ),
        );
      await db.insert(llmModelProviderKeyMappingTable).values({
        llmModelId: model.id,
        providerKeyId: providerKey.id,
        upstreamModelName: getUpstreamModelName(model),
      });
    }
  }
}

function getProviderKeyValues(model: SeedModel): SeedProviderKey {
  const { provider, settings } = model.providerKey;
  if (provider !== 'azure' || !('baseUrl' in settings) || !settings.baseUrl) {
    return { provider, settings };
  }
  try {
    return { provider, settings: { ...settings, baseUrl: new URL(settings.baseUrl).origin } };
  } catch {
    return { provider, settings };
  }
}

export async function syncSeedModelsToBifrost(): Promise<void> {
  await syncAllBifrostProviders({
    bifrostAdminUrl: process.env.BIFROST_ADMIN_URL,
    bifrostAdminUsername: process.env.BIFROST_ADMIN_USERNAME,
    bifrostAdminPassword: process.env.BIFROST_ADMIN_PASSWORD,
    logger: {
      info: (message, context) => {
        console.log(message, context ?? '');
      },
      warning: (message, context) => {
        console.warn(message, context ?? '');
      },
      error: (message, error, context) => {
        console.error(message, error ?? '', context ?? '');
      },
    },
  });
}

// Azure deployments are addressed by the deployment name in the base URL.
function getUpstreamModelName(model: SeedModel): string {
  const { provider, settings } = model.providerKey;
  if (provider !== 'azure' || !('baseUrl' in settings) || !settings.baseUrl) return model.name;
  try {
    const parts = new URL(settings.baseUrl).pathname.split('/').filter(Boolean);
    const deploymentIndex = parts.indexOf('deployments');
    if (deploymentIndex === -1) return model.name;
    return parts[deploymentIndex + 1] ?? model.name;
  } catch {
    return model.name;
  }
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}
