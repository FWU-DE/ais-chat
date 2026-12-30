import z from 'zod';

import {
  CUSTOM_OPENAI_PROVIDER_SUFFIX,
  DEFAULT_IONOS_BASE_URL,
  DEFAULT_OPENAI_BASE_URL,
} from './const';

// The provider is stored in the `provider` column of the provider key; `settings` only holds the
// provider-specific values.
export const llmProviderTypeSchema = z.enum(['ionos', 'openai', 'azure', 'google']);

export const llmProviderKeyIonosSettingsSchema = z.object({
  apiKey: z.string(),
  baseUrl: z.string().default(DEFAULT_IONOS_BASE_URL),
});

export const llmProviderKeyOpenAiSettingsSchema = z.object({
  apiKey: z.string(),
  baseUrl: z.string().default(DEFAULT_OPENAI_BASE_URL),
});

export const llmProviderKeyAzureSettingsSchema = z.object({
  apiKey: z.string(),
  baseUrl: z.string(),
});

export const llmProviderKeyGoogleSettingsSchema = z.object({
  projectId: z.string(),
  location: z.string(),
  authCredentials: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
});

// Registers an arbitrary Bifrost-native provider (e.g. a provider Bifrost supports out of the
// box that isn't one of the types above) using the exact id Bifrost expects, with no
// custom-provider wrapper.
export const llmProviderKeyBifrostNativeSettingsSchema = z.object({
  apiKey: z.string(),
  baseUrl: z.string().optional(),
});

export type LlmProviderKeyIonosSettings = z.infer<typeof llmProviderKeyIonosSettingsSchema>;
export type LlmProviderKeyOpenAiSettings = z.infer<typeof llmProviderKeyOpenAiSettingsSchema>;
export type LlmProviderKeyAzureSettings = z.infer<typeof llmProviderKeyAzureSettingsSchema>;
export type LlmProviderKeyGoogleSettings = z.infer<typeof llmProviderKeyGoogleSettingsSchema>;
export type LlmProviderKeyBifrostNativeSettings = z.infer<
  typeof llmProviderKeyBifrostNativeSettingsSchema
>;

export type LlmProviderKeySettings =
  | LlmProviderKeyIonosSettings
  | LlmProviderKeyOpenAiSettings
  | LlmProviderKeyAzureSettings
  | LlmProviderKeyGoogleSettings
  | LlmProviderKeyBifrostNativeSettings;

// `vertex` is Bifrost's provider id for a `google`-typed key (see `getBifrostProvider`), not a
// valid provider value itself. Names ending in `CUSTOM_OPENAI_PROVIDER_SUFFIX` are reserved too,
// so they can't collide with a generated `openai`-custom-base-URL provider id (see
// `isCustomOpenAiProviderId`).
const RESERVED_LLM_PROVIDER_NAMES: readonly string[] = [...llmProviderTypeSchema.options, 'vertex'];

export function isBifrostNativeProvider(provider: string): boolean {
  return (
    !RESERVED_LLM_PROVIDER_NAMES.includes(provider) &&
    !provider.endsWith(CUSTOM_OPENAI_PROVIDER_SUFFIX)
  );
}

export function isValidLlmProviderName(provider: string): boolean {
  return (
    llmProviderTypeSchema.safeParse(provider).success ||
    (provider.length > 0 && isBifrostNativeProvider(provider))
  );
}

export function getLlmProviderKeySettingsSchema(provider: string) {
  switch (provider) {
    case llmProviderTypeSchema.enum.ionos:
      return llmProviderKeyIonosSettingsSchema;
    case llmProviderTypeSchema.enum.openai:
      return llmProviderKeyOpenAiSettingsSchema;
    case llmProviderTypeSchema.enum.azure:
      return llmProviderKeyAzureSettingsSchema;
    case llmProviderTypeSchema.enum.google:
      return llmProviderKeyGoogleSettingsSchema;
    default:
      return llmProviderKeyBifrostNativeSettingsSchema;
  }
}
