import { z } from 'zod';

import type { BifrostProviderConfig } from './types';

// Validate before writing to Bifrost. Unknown provider fields pass through.

const secretSchema = z.union([
  z.string(),
  z.looseObject({
    value: z.string(),
    env_var: z.string().optional(),
    from_env: z.boolean().optional(),
  }),
]);

const aliasSchema = z.union([
  z.string().min(1),
  z.looseObject({ model_id: z.string().min(1), use_speech_endpoints: z.boolean().optional() }),
]);

const keySchema = z.looseObject({
  id: z.string().optional(),
  name: z.string().min(1),
  value: secretSchema,
  models: z.array(z.string()),
  weight: z.number(),
  enabled: z.boolean().optional(),
  aliases: z.record(z.string(), aliasSchema).optional(),
  azure_key_config: z.looseObject({ endpoint: secretSchema }).optional(),
  vertex_key_config: z
    .looseObject({
      project_id: secretSchema,
      region: secretSchema,
      auth_credentials: secretSchema.optional(),
    })
    .optional(),
});

const allowedRequestsSchema = z.looseObject({
  list_models: z.boolean(),
  chat_completion: z.boolean(),
  chat_completion_stream: z.boolean(),
  responses: z.boolean(),
  responses_stream: z.boolean(),
  embedding: z.boolean(),
  image_generation: z.boolean(),
});

const promptCacheSchema = z.looseObject({
  auto_inject: z.boolean(),
  ttl: z.literal('1h').optional(),
  cache_control_injection_points: z
    .array(
      z.looseObject({
        location: z.literal('message'),
        role: z.enum(['system', 'developer', 'user', 'assistant']).optional(),
        index: z.number().int().optional(),
      }),
    )
    .optional(),
});

const providerSchema = z.looseObject({
  provider: z.string().min(1),
  keys: z.array(keySchema),
  prompt_cache: promptCacheSchema.optional(),
  network_config: z
    .looseObject({
      base_url: z.string().optional(),
      allow_private_network: z.boolean().optional(),
    })
    .optional(),
  custom_provider_config: z
    .looseObject({
      base_provider_type: z.literal('openai'),
      allowed_requests: allowedRequestsSchema.optional(),
    })
    .optional(),
});

// Two entries for one provider id, or two keys that differ only in case, make the sync write the
// same key twice at once. The key name is the identity the sync matches on, in lower case. A
// duplicate would make the writes ambiguous.
const providersSchema = z.array(providerSchema).superRefine((providers, ctx) => {
  const providerIds = new Set<string>();
  providers.forEach((config, index) => {
    if (providerIds.has(config.provider)) {
      ctx.addIssue({ code: 'custom', path: [index, 'provider'], message: 'duplicate provider id' });
    }
    providerIds.add(config.provider);

    const keyNames = new Set<string>();
    config.keys.forEach((key, keyIndex) => {
      const name = key.name.toLowerCase();
      if (keyNames.has(name)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'keys', keyIndex, 'name'],
          message: 'duplicate key name (case-insensitive) within the provider',
        });
      }
      keyNames.add(name);
    });
  });
});

export const syncRequestSchema = z.object({
  providers: providersSchema,
  restartedAfterRunId: z.uuid().optional(),
});

export type SyncRequest = Omit<z.infer<typeof syncRequestSchema>, 'providers'> & {
  providers: BifrostProviderConfig[];
};

export const syncRestartRequiredSchema = z.object({
  rolloutFailureRunId: z.uuid(),
});

export const syncPhaseSchema = z.enum(['idle', 'syncing', 'restarting', 'failed']);

const syncErrorSchema = z.object({
  provider: z.string(),
  step: z.enum(['provider', 'delete-stale', 'virtual-keys']),
  message: z.string(),
});

const syncRunOutcomeSchema = z.object({
  result: z.enum(['ok', 'failed']),
  errors: z.array(syncErrorSchema),
  note: z.string().optional(),
});

const runInfoSchema = z.object({
  id: z.uuid(),
  startedAt: z.string(),
  step: z.string(),
});

export const syncStatusSchema = z.object({
  phase: syncPhaseSchema,
  run: runInfoSchema.optional(),
  lastRun: syncRunOutcomeSchema
    .extend({ id: z.uuid(), startedAt: z.string().optional(), finishedAt: z.string() })
    .optional(),
  lastSyncedHash: z.string().optional(),
});

export type SyncStatus = z.infer<typeof syncStatusSchema>;
export const syncCheckStatusSchema = syncStatusSchema.omit({ lastSyncedHash: true }).extend({
  configuration: z.enum(['unknown', 'synced', 'needs-sync']),
});
export type SyncCheckStatus = z.infer<typeof syncCheckStatusSchema>;
export type RunInfo = z.infer<typeof runInfoSchema>;
export type RunOutcome = z.infer<typeof syncRunOutcomeSchema>;
export type SyncError = z.infer<typeof syncErrorSchema>;

/** Request body validation. Returns issue paths only, never the input (it contains provider keys). */
export function parseSyncRequest(
  body: unknown,
): { ok: true; request: SyncRequest } | { ok: false; issues: string[] } {
  const result = syncRequestSchema.safeParse(body);
  if (!result.success) {
    return {
      ok: false,
      issues: result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    };
  }
  // The schema checks the fields the sync relies on and passes the rest through unchanged.
  return { ok: true, request: result.data };
}
