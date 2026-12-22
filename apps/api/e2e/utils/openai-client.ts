import OpenAI from 'openai';

import { apiKey } from './api';

/** OpenAI SDK client pointed at the API under test, to check SDK compatibility. */
export function createOpenAIClient(baseURL: string | undefined): OpenAI {
  if (!baseURL) throw new Error('Playwright baseURL is not set');
  return new OpenAI({ apiKey, baseURL: `${baseURL}/v1` });
}
