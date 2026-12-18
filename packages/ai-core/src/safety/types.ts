import type { LlmModelWithSecrets } from '@ais-chat/api-database';
import type { LlmProviderKeyGoogleSettings } from '@ais-chat/api-database/llm-model';

export type SafetyResult =
  | { safe: true }
  | {
      safe: false;
      categories: string[];
    };

export type SafetyImage = {
  type: 'image';
  contentType: string;
  url: string;
};

export type SafetyMessage = {
  role: 'user' | 'assistant';
  content: string;
  images?: SafetyImage[];
};

export type SafetyCheckArgs = {
  model: string;
  messages: SafetyMessage[];
};

export type SafetyCheckFn = (args: SafetyCheckArgs) => Promise<SafetyResult>;

// Safety models run on Google Vertex AI directly, with the credentials of their provider key.
export type AiModel = LlmModelWithSecrets & { googleSettings: LlmProviderKeyGoogleSettings };
