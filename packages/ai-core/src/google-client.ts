import type { LlmProviderKeyGoogleSettings } from '@ais-chat/api-database/llm-model';
import { GoogleAuth, type GoogleAuthOptions } from 'google-auth-library';

import { ProviderConfigurationError } from './errors';

const GOOGLE_CLOUD_PLATFORM_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getGoogleAuthOptions(
  settings: LlmProviderKeyGoogleSettings,
  requireCredentials = false,
): GoogleAuthOptions {
  const authCredentials = settings.authCredentials;
  if (authCredentials === undefined) {
    if (requireCredentials) {
      throw new ProviderConfigurationError('Google requires inline credentials');
    }

    return { scopes: [GOOGLE_CLOUD_PLATFORM_SCOPE] };
  }

  if (typeof authCredentials !== 'string') {
    return { credentials: authCredentials, scopes: [GOOGLE_CLOUD_PLATFORM_SCOPE] };
  }

  try {
    const credentials = JSON.parse(authCredentials) as unknown;
    if (!isRecord(credentials)) {
      throw new ProviderConfigurationError('Google credentials must be a JSON object');
    }

    return { credentials, scopes: [GOOGLE_CLOUD_PLATFORM_SCOPE] };
  } catch (error) {
    if (error instanceof ProviderConfigurationError) {
      throw error;
    }

    throw new ProviderConfigurationError('Google credentials must be valid JSON');
  }
}

export function createGoogleAuth(settings: LlmProviderKeyGoogleSettings): GoogleAuth {
  return new GoogleAuth(getGoogleAuthOptions(settings, true));
}
