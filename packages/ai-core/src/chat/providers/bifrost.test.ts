import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiModel } from '../types';
import type { StreamEvent } from '../types';
import { constructBifrostAgenticStreamFn, constructBifrostTextGenerationFn } from './bifrost';

const { responsesCreateMock, openAiConstructorMock, instrumentOpenAiClientMock, MockOpenAI } =
  vi.hoisted(() => {
    const responsesCreateMock = vi.fn();
    const openAiConstructorMock = vi.fn();
    const instrumentOpenAiClientMock = vi.fn((client) => client);

    class MockOpenAI {
      responses = {
        create: responsesCreateMock,
      };

      constructor(options: unknown) {
        openAiConstructorMock(options);
      }
    }

    return {
      responsesCreateMock,
      openAiConstructorMock,
      instrumentOpenAiClientMock,
      MockOpenAI,
    };
  });

vi.mock('openai', () => ({
  default: MockOpenAI,
}));

vi.mock('@sentry/server-utils', () => ({
  instrumentOpenAiClient: instrumentOpenAiClientMock,
}));

vi.mock('@ais-chat/api-database', () => ({
  dbGetModelIdByProviderAndUpstreamName: vi.fn(),
}));

vi.mock('../../env', () => ({
  env: {
    bifrostApiKey: 'bifrost-api-key',
    bifrostBaseUrl: 'http://localhost:8089/openai/v1',
  },
}));

function createBifrostModel(settingProvider: 'azure' | 'openai' | 'ionos' | 'google'): AiModel {
  return {
    id: 'model-bifrost',
    name: 'gpt-5',
    displayName: 'GPT-5',
    provider: 'bifrost',
    setting:
      settingProvider === 'google'
        ? { provider: 'google', projectId: 'project', location: 'europe-west3' }
        : {
            provider: settingProvider,
            apiKey: 'upstream-api-key',
            baseUrl: 'https://example.com/v1',
          },
    additionalParameters: {},
    reasoning: { effort: 'low' },
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    description: 'Bifrost test model',
    isDeleted: false,
    useBifrost: true,
    isNew: false,
    priceMetadata: {
      type: 'text',
      completionTokenPriceInCentPer1MillionTokens: 1,
      promptTokenPriceInCentPer1MillionTokens: 1,
    },
    supportedImageFormats: [],
    imageGenerationConfig: null,
    safetyFilterEnabled: true,
    vendor: null,
    modelConfig: null,
  } satisfies AiModel;
}

// Mirrors the real OpenAI SDK's `APIPromise`: `create()` returns a value with a synchronous
// `withResponse()` method that resolves to the parsed body plus the raw HTTP response.
function mockResponseWithHeaders(data: unknown, headers: Record<string, string> = {}) {
  return {
    withResponse: async () => ({ data, response: { headers: new Headers(headers) } }),
  };
}

describe('Bifrost chat provider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ['incomplete', true],
    ['completed', undefined],
  ] as const)('reports a response with status %s as incomplete: %s', async (status, expected) => {
    responsesCreateMock.mockReturnValue(
      mockResponseWithHeaders({
        status,
        output: [{ type: 'message', content: [{ type: 'output_text', text: 'Partial' }] }],
        usage: { input_tokens: 10, output_tokens: 20, total_tokens: 30 },
      }),
    );
    const model = createBifrostModel('azure');

    const result = await constructBifrostTextGenerationFn(model)({
      messages: [{ role: 'user', content: 'Hello' }],
      model: model.name,
    });

    expect(result.isIncomplete).toBe(expected);
  });

  it('uses the Responses API with a bare logical model name', async () => {
    responsesCreateMock.mockReturnValue(
      mockResponseWithHeaders({
        output: [
          {
            type: 'message',
            content: [{ type: 'output_text', text: 'Hello from Bifrost' }],
          },
        ],
        usage: { input_tokens: 10, output_tokens: 20, total_tokens: 30 },
      }),
    );

    const model = createBifrostModel('azure');
    const generateText = constructBifrostTextGenerationFn(model);

    const result = await generateText({
      messages: [{ role: 'user', content: 'Hello' }],
      model: model.name,
      maxTokens: 128,
      temperature: 0.5,
    });

    expect(openAiConstructorMock).toHaveBeenCalledWith({
      apiKey: 'bifrost-api-key',
      baseURL: 'http://localhost:8089/openai/v1',
      defaultHeaders: { 'x-bf-vk': 'bifrost-api-key' },
    });
    expect(responsesCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-5',
        stream: false,
        max_output_tokens: 128,
        reasoning: { effort: 'low' },
      }),
      expect.anything(),
    );
    expect(responsesCreateMock.mock.calls[0]?.[0]).not.toHaveProperty('temperature');
    expect(result).toEqual({
      text: 'Hello from Bifrost',
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
    });
  });

  it('maps prompt-cache tokens into the usage of non-streaming and streamed responses', async () => {
    const usage = {
      input_tokens: 100,
      output_tokens: 5,
      total_tokens: 105,
      input_tokens_details: { cached_read_tokens: 60, cached_write_tokens: 30 },
    };
    const expected = {
      promptTokens: 100,
      completionTokens: 5,
      totalTokens: 105,
      cachedPromptTokens: 60,
      cacheWriteTokens: 30,
    };
    const model = createBifrostModel('azure');

    responsesCreateMock.mockReturnValueOnce(
      mockResponseWithHeaders({
        output: [{ type: 'message', content: [{ type: 'output_text', text: 'Hi' }] }],
        usage,
      }),
    );
    const result = await constructBifrostTextGenerationFn(model)({
      messages: [{ role: 'user', content: 'Hi' }],
      model: model.name,
    });
    expect(result.usage).toEqual(expected);

    responsesCreateMock.mockReturnValueOnce(
      mockResponseWithHeaders({
        [Symbol.asyncIterator]: async function* () {
          yield { type: 'response.completed', response: { usage } };
        },
      }),
    );
    const events: StreamEvent[] = [];
    for await (const event of constructBifrostAgenticStreamFn(model)({
      messages: [{ role: 'user', content: 'Hi' }],
      model: model.name,
    })) {
      events.push(event);
    }
    expect(events).toEqual([{ type: 'finish', usage: expected }]);
  });

  it('uses the same logical name regardless of provider settings', async () => {
    responsesCreateMock.mockReturnValue(
      mockResponseWithHeaders({
        output: [{ type: 'message', content: [{ type: 'output_text', text: 'Vertex' }] }],
        usage: { input_tokens: 1, output_tokens: 2, total_tokens: 3 },
      }),
    );

    const model = createBifrostModel('google');
    const generateText = constructBifrostTextGenerationFn(model);

    await generateText({ messages: [{ role: 'user', content: 'Hello' }], model: model.name });

    expect(responsesCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gpt-5' }),
      expect.anything(),
    );
  });

  it('strips the anthropic prefix from logical model names', async () => {
    responsesCreateMock.mockReturnValue(
      mockResponseWithHeaders({
        output: [{ type: 'message', content: [{ type: 'output_text', text: 'Claude' }] }],
        usage: { input_tokens: 1, output_tokens: 2, total_tokens: 3 },
      }),
    );

    const model = {
      ...createBifrostModel('google'),
      name: 'anthropic/claude-3-5-sonnet-v2@20241022',
    };
    const generateText = constructBifrostTextGenerationFn(model);

    await generateText({ messages: [{ role: 'user', content: 'Hello' }], model: model.name });

    expect(responsesCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'claude-3-5-sonnet-v2@20241022' }),
      expect.anything(),
    );
  });

  it.each(['response.completed', 'response.incomplete', 'response.failed'] as const)(
    'streams text and captures usage from a %s event',
    async (eventType) => {
      responsesCreateMock.mockReturnValue(
        mockResponseWithHeaders({
          [Symbol.asyncIterator]: async function* () {
            yield { type: 'response.output_text.delta', delta: 'Hello' };
            yield { type: 'response.output_text.delta', delta: ' world' };
            yield {
              type: eventType,
              response: { usage: { input_tokens: 4, output_tokens: 5, total_tokens: 9 } },
            };
          },
        }),
      );

      const model = createBifrostModel('ionos');
      const events: StreamEvent[] = [];

      for await (const event of constructBifrostAgenticStreamFn(model)({
        messages: [{ role: 'user', content: 'Hello' }],
        model: model.name,
      })) {
        events.push(event);
      }

      expect(events).toEqual([
        { type: 'text', delta: 'Hello' },
        { type: 'text', delta: ' world' },
        { type: 'finish', usage: { promptTokens: 4, completionTokens: 5, totalTokens: 9 } },
      ]);
      expect(responsesCreateMock).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'gpt-5' }),
        expect.anything(),
      );
    },
  );

  it('resolves provider/model from response headers, ignoring body extra_fields entirely', async () => {
    // Regression test: Bifrost only reliably reports the routed provider/model in response
    // headers for streaming requests; the body's `extra_fields` can carry a stale, empty
    // snapshot from an earlier chunk (see the comment on `BifrostExtraFields`), so it's not
    // read at all for this purpose.
    responsesCreateMock.mockReturnValue(
      mockResponseWithHeaders(
        {
          [Symbol.asyncIterator]: async function* () {
            yield { type: 'response.output_text.delta', delta: 'Hi' };
            yield {
              type: 'response.completed',
              response: {
                usage: { input_tokens: 1, output_tokens: 2, total_tokens: 3 },
                // Stale/empty placeholder, as actually observed from Bifrost on streaming calls.
                extra_fields: { request_type: '', routing_info: {}, chunk_index: 0 },
              },
            };
          },
        },
        {
          'x-bifrost-routing-info-provider': 'azure',
          'x-bifrost-routing-info-requested-model': 'gpt-5',
          'x-bifrost-routing-info-model': 'gpt-5',
        },
      ),
    );

    const model = createBifrostModel('azure');
    const events: StreamEvent[] = [];
    for await (const event of constructBifrostAgenticStreamFn(model)({
      messages: [{ role: 'user', content: 'Hi' }],
      model: model.name,
    })) {
      events.push(event);
    }

    expect(events).toEqual([
      { type: 'text', delta: 'Hi' },
      {
        type: 'finish',
        usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
        modelId: model.id,
        provider: 'azure',
        modelName: 'gpt-5',
      },
    ]);
  });

  it('uses the actual deployment when identifying a fallback response', async () => {
    responsesCreateMock.mockReturnValue(
      mockResponseWithHeaders(
        {
          output: [{ type: 'message', content: [{ type: 'output_text', text: 'Fallback' }] }],
          usage: { input_tokens: 1, output_tokens: 2, total_tokens: 3 },
        },
        {
          'x-bifrost-routing-info-requested-model': 'azure/primary',
          'x-bifrost-routing-info-model': 'openai/fallback',
        },
      ),
    );

    const primary = createBifrostModel('azure');
    const fallback = {
      ...createBifrostModel('openai'),
      id: 'model-fallback',
      name: 'anthropic/fallback',
    };
    const generateText = constructBifrostTextGenerationFn(primary);

    const result = await generateText({
      messages: [{ role: 'user', content: 'Hello' }],
      model: primary.name,
      fallbackModels: [fallback],
    });

    expect(responsesCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ fallbacks: ['fallback'] }),
      expect.anything(),
    );
    expect(result.modelId).toBe('model-fallback');
  });

  it.each([
    ['a non-reasoning model', null, { temperature: 0.2, top_p: 0.9 }],
    ['a reasoning model', { effort: 'low' as const }, {}],
  ])('sends sampling parameters only to %s', async (_label, reasoning, expected) => {
    responsesCreateMock.mockReturnValue(
      mockResponseWithHeaders({
        [Symbol.asyncIterator]: async function* () {
          yield {
            type: 'response.completed',
            response: { usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } },
          };
        },
      }),
    );
    const model = { ...createBifrostModel('azure'), reasoning };
    const stream = constructBifrostAgenticStreamFn(model)({
      messages: [{ role: 'user', content: 'Hello' }],
      model: model.name,
      temperature: 0.2,
      topP: 0.9,
    });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    for await (const _event of stream) {
      // drain
    }

    const request = responsesCreateMock.mock.calls[0]?.[0];
    expect({ temperature: request.temperature, top_p: request.top_p }).toEqual({
      temperature: undefined,
      top_p: undefined,
      ...expected,
    });
  });
});
