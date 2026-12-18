import type { LlmProviderKeyWithModels } from '../../functions';
import {
  DEFAULT_OPENAI_BASE_URL,
  isBifrostNativeProvider,
  llmProviderKeyAzureSettingsSchema,
  llmProviderKeyBifrostNativeSettingsSchema,
  llmProviderKeyGoogleSettingsSchema,
  llmProviderKeyIonosSettingsSchema,
  llmProviderKeyOpenAiSettingsSchema,
} from '../../llm-model';
import type {
  BifrostKey,
  BifrostKeyAlias,
  BifrostPromptCacheConfig,
  BifrostProviderConfig,
} from '../types';
import {
  buildCustomOpenAiProviderId,
  buildOpenAiCompatibleProviderConfig,
} from './openai-compatible';
import { buildKey, getBifrostModelName, getOrigin } from './utils';

/**
 * Azure AI Speech speaks SSML at `{endpoint}/tts/cognitiveservices/v1`, not the Azure OpenAI
 * deployment path. Azure OpenAI TTS deployments are speech models too, so the route is only
 * switched for models that explicitly opt in via `modelConfig.useAzureSpeechEndpoint`.
 */
function withSpeechEndpointAliases(
  key: BifrostKey,
  providerKey: LlmProviderKeyWithModels,
): BifrostKey {
  const azureSpeechModelNames = new Set(
    providerKey.models
      .filter(({ model }) => model.modelConfig?.useAzureSpeechEndpoint === true)
      // TODO(TD-1484): Use model.name directly when the follow-up PR removes prefix translation.
      .map(({ model }) => getBifrostModelName(model.name)),
  );
  if (azureSpeechModelNames.size === 0 || !key.aliases) return key;

  const aliases: Record<string, BifrostKeyAlias> = {};
  for (const [name, alias] of Object.entries(key.aliases)) {
    aliases[name] =
      azureSpeechModelNames.has(name) && typeof alias === 'string'
        ? { model_id: alias, use_speech_endpoints: true }
        : alias;
  }
  return { ...key, aliases };
}

export function buildAzureProviderConfig(
  providerKey: LlmProviderKeyWithModels,
): BifrostProviderConfig | undefined {
  if (providerKey.provider !== 'azure') return undefined;
  const parsed = llmProviderKeyAzureSettingsSchema.safeParse(providerKey.settings);
  if (!parsed.success) return undefined;
  const settings = parsed.data;
  const endpoint = getOrigin(settings.baseUrl);
  if (!endpoint) return undefined;
  return {
    provider: 'azure',
    keys: [
      withSpeechEndpointAliases(
        buildKey('azure', providerKey, settings.apiKey, {
          azure_key_config: { endpoint },
        }),
        providerKey,
      ),
    ],
  };
}

export function buildOpenAiProviderConfig(
  providerKey: LlmProviderKeyWithModels,
): BifrostProviderConfig | undefined {
  if (providerKey.provider !== 'openai') return undefined;
  const parsed = llmProviderKeyOpenAiSettingsSchema.safeParse(providerKey.settings);
  if (!parsed.success) return undefined;
  const settings = parsed.data;
  if (settings.baseUrl === DEFAULT_OPENAI_BASE_URL) {
    return {
      provider: 'openai',
      keys: [buildKey('openai', providerKey, settings.apiKey)],
    };
  }
  return buildOpenAiCompatibleProviderConfig(
    buildCustomOpenAiProviderId(providerKey.name),
    providerKey,
    settings.apiKey,
    settings.baseUrl,
  );
}

export function buildIonosProviderConfig(
  providerKey: LlmProviderKeyWithModels,
): BifrostProviderConfig | undefined {
  if (providerKey.provider !== 'ionos') return undefined;
  const parsed = llmProviderKeyIonosSettingsSchema.safeParse(providerKey.settings);
  if (!parsed.success) return undefined;
  const settings = parsed.data;
  return buildOpenAiCompatibleProviderConfig(
    'ionos',
    providerKey,
    settings.apiKey,
    settings.baseUrl,
    // Ionos doesn't support the Responses API.
    {
      list_models: true,
      chat_completion: true,
      chat_completion_stream: true,
      responses: false,
      responses_stream: false,
      embedding: true,
      image_generation: true,
    },
  );
}

// Caches the system prompt and everything up to the latest user message for the next turn.
// Bifrost only injects markers for Claude models; Gemini on Vertex is left untouched.
const VERTEX_PROMPT_CACHE: BifrostPromptCacheConfig = {
  auto_inject: true,
  cache_control_injection_points: [
    { location: 'message', role: 'system' },
    { location: 'message', role: 'user', index: -1 },
  ],
};

export function buildVertexProviderConfig(
  providerKey: LlmProviderKeyWithModels,
): BifrostProviderConfig | undefined {
  if (providerKey.provider !== 'google') return undefined;
  const gatewayModels = providerKey.models.filter(
    ({ model }) => !model.isDeleted && model.priceMetadata.type !== 'safety',
  );
  if (gatewayModels.length === 0) return undefined;
  const parsed = llmProviderKeyGoogleSettingsSchema.safeParse(providerKey.settings);
  if (!parsed.success) return undefined;
  const settings = parsed.data;
  if (
    settings.authCredentials === undefined ||
    (typeof settings.authCredentials === 'string' && settings.authCredentials.trim() === '')
  ) {
    throw new Error(
      `Google provider key "${providerKey.name}" requires authCredentials for active Bifrost models`,
    );
  }
  const authCredentials =
    typeof settings.authCredentials === 'string'
      ? settings.authCredentials
      : JSON.stringify(settings.authCredentials);
  return {
    provider: 'vertex',
    prompt_cache: VERTEX_PROMPT_CACHE,
    keys: [
      buildKey('vertex', { ...providerKey, models: gatewayModels }, '', {
        vertex_key_config: {
          project_id: settings.projectId,
          region: settings.location,
          auth_credentials: authCredentials,
        },
      }),
    ],
  };
}

// Registers an arbitrary Bifrost-native provider using its exact id, with no custom-provider
// wrapper. Used for provider keys whose `provider` isn't one of our reserved values.
export function buildBifrostNativeProviderConfig(
  providerKey: LlmProviderKeyWithModels,
): BifrostProviderConfig | undefined {
  if (!isBifrostNativeProvider(providerKey.provider)) return undefined;
  const parsed = llmProviderKeyBifrostNativeSettingsSchema.safeParse(providerKey.settings);
  if (!parsed.success) return undefined;
  const settings = parsed.data;
  return {
    provider: providerKey.provider,
    // Always present (even with `base_url: undefined`, dropped by `JSON.stringify`), so an update
    // explicitly clears a previously-configured base URL instead of the sync falling back to
    // Bifrost's existing network_config for this provider (see `getUpdateProviderPayload`).
    network_config: { base_url: settings.baseUrl },
    keys: [buildKey(providerKey.provider, providerKey, settings.apiKey)],
  };
}
