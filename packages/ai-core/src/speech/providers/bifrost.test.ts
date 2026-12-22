import { describe, expect, it, vi } from 'vitest';

import type { AiModel } from '../types';
import {
  constructBifrostSpeechGenerationFn,
  constructBifrostStreamingSpeechGenerationFn,
} from './bifrost';

const { createSpeech } = vi.hoisted(() => ({ createSpeech: vi.fn() }));

vi.mock('openai', () => ({
  default: class {
    audio = { speech: { create: createSpeech } };
  },
}));
vi.mock('@sentry/server-utils', () => ({ instrumentOpenAiClient: (client: unknown) => client }));
vi.mock('../../env', () => ({ env: { bifrostBaseUrl: 'http://localhost:8089/openai/v1' } }));

const model = { name: 'logical-speech-model' } as AiModel;

describe('Bifrost speech routing identity', () => {
  it.each<Record<string, string>>([
    { 'x-bifrost-routing-info-provider': 'azure', 'x-bifrost-routing-info-model': 'azure/tts' },
    { 'x-bifrost-provider': 'azure', 'x-bifrost-resolved-model': 'azure/tts' },
    {},
  ])('preserves routing identity for streaming and buffered speech: %j', async (headers) => {
    createSpeech.mockImplementation(
      async () =>
        new Response(
          `data: ${JSON.stringify({ type: 'speech.audio.delta', audio: Buffer.from('audio').toString('base64') })}\n\ndata: ${JSON.stringify({ type: 'speech.audio.done', usage: { input_chars: 5 } })}\n\n`,
          { headers },
        ),
    );
    const args = { text: 'hello', voice: 'alloy', abortSignal: new AbortController().signal };
    const expected = Object.keys(headers).length
      ? { provider: 'azure', modelName: 'tts' }
      : { provider: undefined, modelName: undefined };
    const streamed = await constructBifrostStreamingSpeechGenerationFn(model)(args);
    expect(streamed).toMatchObject(expected);
    for await (const chunk of streamed.chunks) expect(chunk).toEqual(Buffer.from('audio'));
    expect(await streamed.usage).toEqual({ characters: 5 });
    const buffered = await constructBifrostSpeechGenerationFn(model)(args);
    expect(buffered).toMatchObject({ ...expected, audioBuffer: Buffer.from('audio') });
  });
});
