import type {
  ChatCompletionFunctionTool,
  ChatCompletionMessageParam,
} from 'openai/resources/chat/completions.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { chatCompletion, chatCompletionStream } from './chat';

const mocks = vi.hoisted(() => ({
  checkInputSafety: vi.fn(),
  generateAgenticStreamByNameWithBilling: vi.fn(),
}));

vi.mock('@ais-chat/ai-core', () => ({
  checkInputSafety: mocks.checkInputSafety,
  generateAgenticStreamByNameWithBilling: mocks.generateAgenticStreamByNameWithBilling,
}));

/** ai-core streams are async generators. */
async function* streamOf(events: unknown[]) {
  for (const event of events) {
    yield await Promise.resolve(event);
  }
}

describe('chat safety integration', () => {
  const model = { name: 'test-model' };
  const usage = { promptTokens: 2, completionTokens: 3, totalTokens: 5 };
  const apiKeyId = 'api-key-id';

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkInputSafety.mockResolvedValue(undefined);
    mocks.generateAgenticStreamByNameWithBilling.mockResolvedValue({
      model,
      stream: streamOf([
        { type: 'text', delta: 'A ' },
        { type: 'reasoning_summary', delta: 'Thinking' },
        { type: 'text', delta: 'safe answer' },
        { type: 'finish', usage },
      ]),
    });
  });

  it('checks non-streaming input before generating and continues when safe', async () => {
    const messages: ChatCompletionMessageParam[] = [{ role: 'user', content: 'Hello' }];

    const result = await chatCompletion({
      modelName: 'test-model',
      messages,
      apiKeyId,
      safetyModelName: 'safety-model',
      maxTokens: 20,
      temperature: 0.4,
    });

    expect(mocks.checkInputSafety).toHaveBeenCalledWith(
      'safety-model',
      [{ role: 'user', content: 'Hello', images: undefined }],
      apiKeyId,
    );
    expect(mocks.generateAgenticStreamByNameWithBilling).toHaveBeenCalledWith(
      'test-model',
      [{ role: 'user', content: 'Hello' }],
      apiKeyId,
      { maxTokens: 20, temperature: 0.4 },
    );
    expect(result.choices[0]?.message.content).toBe('A safe answer');
    expect(result.choices[0]?.message).not.toHaveProperty('tool_calls');
    expect(result.choices[0]?.finish_reason).toBe('stop');
    expect(result.usage).toEqual({ prompt_tokens: 2, completion_tokens: 3, total_tokens: 5 });
  });

  it('blocks unsafe non-streaming input before text generation', async () => {
    const safetyError = new Error('Input was blocked by the safety model');
    mocks.checkInputSafety.mockRejectedValue(safetyError);
    const messages: ChatCompletionMessageParam[] = [{ role: 'user', content: 'Unsafe request' }];

    await expect(
      chatCompletion({
        modelName: 'test-model',
        messages,
        apiKeyId,
        safetyModelName: 'safety-model',
      }),
    ).rejects.toBe(safetyError);

    expect(mocks.generateAgenticStreamByNameWithBilling).not.toHaveBeenCalled();
  });

  it('checks streaming input before generating and continues when safe', async () => {
    const messages: ChatCompletionMessageParam[] = [{ role: 'user', content: 'Hello' }];

    const stream = await chatCompletionStream({
      modelName: 'test-model',
      messages,
      apiKeyId,
      safetyModelName: 'safety-model',
      maxTokens: 20,
      temperature: 0.4,
    });
    const output = new TextDecoder().decode(await new Response(stream).arrayBuffer());

    expect(mocks.checkInputSafety).toHaveBeenCalledWith(
      'safety-model',
      [{ role: 'user', content: 'Hello', images: undefined }],
      apiKeyId,
    );
    expect(mocks.generateAgenticStreamByNameWithBilling).toHaveBeenCalledWith(
      'test-model',
      [{ role: 'user', content: 'Hello' }],
      apiKeyId,
      { maxTokens: 20, temperature: 0.4, abortSignal: expect.any(AbortSignal) },
    );
    expect(output).toContain('"content":"A "');
    expect(output).toContain('"content":"safe answer"');
    expect(output.split('\n\n')[0]).toContain('"delta":{"role":"assistant","content":""}');
    expect(output).not.toContain('Thinking');
    expect(output).toContain('"finish_reason":"stop"');
  });

  it('blocks unsafe streaming input before text generation', async () => {
    mocks.checkInputSafety.mockRejectedValue(new Error('Input was blocked by the safety model'));
    const messages: ChatCompletionMessageParam[] = [{ role: 'user', content: 'Unsafe request' }];

    await expect(
      chatCompletionStream({
        modelName: 'test-model',
        messages,
        apiKeyId,
        safetyModelName: 'safety-model',
      }),
    ).rejects.toThrow('Input was blocked by the safety model');

    expect(mocks.generateAgenticStreamByNameWithBilling).not.toHaveBeenCalled();
  });

  it('forwards the full user and assistant context and attachments to the safety check', async () => {
    const messages: ChatCompletionMessageParam[] = [
      { role: 'user', content: 'Earlier message' },
      { role: 'assistant', content: 'Earlier answer' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Describe this image' },
          { type: 'image_url', image_url: { url: 'https://example.com/photo.jpg' } },
        ],
      },
    ];

    await chatCompletion({
      modelName: 'test-model',
      messages,
      apiKeyId,
      safetyModelName: 'safety-model',
    });

    expect(mocks.checkInputSafety).toHaveBeenCalledWith(
      'safety-model',
      [
        { role: 'user', content: 'Earlier message', images: undefined },
        { role: 'assistant', content: 'Earlier answer', images: undefined },
        {
          role: 'user',
          content: 'Describe this image',
          images: [
            { type: 'image', url: 'https://example.com/photo.jpg', contentType: 'image/jpeg' },
          ],
        },
      ],
      apiKeyId,
    );
  });
});

describe('client-defined tools', () => {
  const model = { name: 'test-model' };
  const usage = { promptTokens: 20, completionTokens: 5, totalTokens: 25 };
  const apiKeyId = 'api-key-id';
  const tools: ChatCompletionFunctionTool[] = [
    {
      type: 'function',
      function: {
        name: 'get_weather',
        description: 'Current weather',
        parameters: { type: 'object', properties: { city: { type: 'string' } } },
      },
    },
  ];
  const messages: ChatCompletionMessageParam[] = [{ role: 'user', content: 'Weather in Munich?' }];
  const toolCall = { id: 'call_1', name: 'get_weather', arguments: '{"city":"Munich"}' };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.generateAgenticStreamByNameWithBilling.mockResolvedValue({
      model,
      stream: streamOf([
        { type: 'text', delta: 'Checking.' },
        { type: 'tool_call', call: toolCall },
        { type: 'finish', usage },
      ]),
    });
  });

  it('passes tools to the agentic stream with strict mode off by default', async () => {
    await chatCompletion({
      modelName: 'test-model',
      messages,
      apiKeyId,
      tools,
      toolChoice: 'auto',
    });

    expect(mocks.generateAgenticStreamByNameWithBilling).toHaveBeenCalledWith(
      'test-model',
      [{ role: 'user', content: 'Weather in Munich?' }],
      apiKeyId,
      {
        maxTokens: undefined,
        temperature: undefined,
        toolChoice: 'auto',
        tools: [
          {
            name: 'get_weather',
            description: 'Current weather',
            parameters: { type: 'object', properties: { city: { type: 'string' } } },
            strict: false,
          },
        ],
      },
    );
  });

  it('returns tool calls in OpenAI format for non-streaming requests', async () => {
    const result = await chatCompletion({ modelName: 'test-model', messages, apiKeyId, tools });

    expect(result.choices[0]?.finish_reason).toBe('tool_calls');
    expect(result.choices[0]?.message).toMatchObject({
      role: 'assistant',
      content: 'Checking.',
      tool_calls: [
        {
          id: 'call_1',
          type: 'function',
          function: { name: 'get_weather', arguments: '{"city":"Munich"}' },
        },
      ],
    });
    expect(result.usage).toEqual({ prompt_tokens: 20, completion_tokens: 5, total_tokens: 25 });
  });

  it('streams tool calls as delta.tool_calls and finishes with tool_calls', async () => {
    const stream = await chatCompletionStream({
      modelName: 'test-model',
      messages,
      apiKeyId,
      tools,
    });
    const output = new TextDecoder().decode(await new Response(stream).arrayBuffer());

    expect(output).toContain('"delta":{"content":"Checking."}');
    expect(output).toContain(
      '"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"get_weather","arguments":"{\\"city\\":\\"Munich\\"}"}}]}',
    );
    expect(output).toContain('"finish_reason":"tool_calls"');
  });

  it('checks tool results and tool call arguments with the safety model', async () => {
    mocks.checkInputSafety.mockResolvedValue(undefined);
    const toolMessages: ChatCompletionMessageParam[] = [
      ...messages,
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'call_1',
            type: 'function',
            function: { name: 'get_weather', arguments: '{"city":"Munich"}' },
          },
        ],
      },
      { role: 'tool', content: 'Sunny, 3 °C', tool_call_id: 'call_1' },
    ];

    await chatCompletion({
      modelName: 'test-model',
      messages: toolMessages,
      apiKeyId,
      tools,
      safetyModelName: 'safety-model',
    });

    expect(mocks.checkInputSafety).toHaveBeenCalledWith(
      'safety-model',
      [
        { role: 'user', content: 'Weather in Munich?', images: undefined },
        { role: 'assistant', content: '{"city":"Munich"}', images: undefined },
        { role: 'user', content: 'Sunny, 3 °C', images: undefined },
      ],
      apiKeyId,
    );
  });

  it('uses a strict-mode compatible schema for tools without parameters', async () => {
    await chatCompletion({
      modelName: 'test-model',
      messages,
      apiKeyId,
      tools: [{ type: 'function', function: { name: 'ping', strict: true } }],
    });

    expect(mocks.generateAgenticStreamByNameWithBilling.mock.calls[0]?.[3].tools).toEqual([
      {
        name: 'ping',
        description: '',
        parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
        strict: true,
      },
    ]);
  });

  it('sends no tools when the tool list is empty', async () => {
    await chatCompletion({
      modelName: 'test-model',
      messages,
      apiKeyId,
      tools: [],
      toolChoice: 'required',
    });

    expect(mocks.generateAgenticStreamByNameWithBilling.mock.calls[0]?.[3]).toEqual({
      maxTokens: undefined,
      temperature: undefined,
    });
  });
});

describe('OpenAI compatibility options', () => {
  const model = { name: 'test-model' };
  const usage = { promptTokens: 2, completionTokens: 3, totalTokens: 5 };
  const apiKeyId = 'api-key-id';
  const messages: ChatCompletionMessageParam[] = [{ role: 'user', content: 'Hello' }];

  function mockStream(events: unknown[]) {
    mocks.generateAgenticStreamByNameWithBilling.mockResolvedValue({
      model,
      stream: streamOf(events),
    });
  }

  async function readStream(stream: ReadableStream<Uint8Array>) {
    return new TextDecoder().decode(await new Response(stream).arrayBuffer());
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockStream([
      { type: 'text', delta: '{"city":"Munich"}' },
      { type: 'finish', usage },
    ]);
  });

  it('maps response format, named tool choice and sampling options to ai-core', async () => {
    await chatCompletion({
      modelName: 'test-model',
      messages,
      apiKeyId,
      topP: 0.5,
      tools: [{ type: 'function', function: { name: 'get_weather' } }],
      toolChoice: { type: 'function', function: { name: 'get_weather' } },
      parallelToolCalls: false,
      responseFormat: {
        type: 'json_schema',
        json_schema: { name: 'answer', schema: { type: 'object' }, strict: true },
      },
    });

    expect(mocks.generateAgenticStreamByNameWithBilling.mock.calls[0]?.[3]).toMatchObject({
      topP: 0.5,
      toolChoice: { type: 'function', name: 'get_weather' },
      parallelToolCalls: false,
      responseFormat: {
        type: 'json_schema',
        name: 'answer',
        schema: { type: 'object' },
        strict: true,
      },
    });
  });

  it('reports a truncated answer with finish_reason length', async () => {
    mockStream([
      { type: 'text', delta: 'Hel' },
      { type: 'finish', usage, finishReason: 'length' },
    ]);

    const result = await chatCompletion({ modelName: 'test-model', messages, apiKeyId });

    expect(result.choices[0]?.finish_reason).toBe('length');
  });

  it('sends the usage in a final chunk only when include_usage is set', async () => {
    const withUsage = await readStream(
      await chatCompletionStream({
        modelName: 'test-model',
        messages,
        apiKeyId,
        includeUsage: true,
      }),
    );
    mockStream([
      { type: 'text', delta: 'Hi' },
      { type: 'finish', usage },
    ]);
    const withoutUsage = await readStream(
      await chatCompletionStream({ modelName: 'test-model', messages, apiKeyId }),
    );

    const lastChunk = JSON.parse(
      withUsage
        .trim()
        .split('\n\n')
        .at(-1)!
        .replace(/^data: /, ''),
    );
    expect(lastChunk).toMatchObject({
      choices: [],
      usage: { prompt_tokens: 2, completion_tokens: 3, total_tokens: 5 },
    });
    expect(withoutUsage).not.toContain('"usage"');
  });

  it('keeps finish_reason length when a cut-off answer contains a tool call', async () => {
    const toolCall = { id: 'call_1', name: 'get_weather', arguments: '{"city":"Mu' };
    const events = [
      { type: 'tool_call', call: toolCall },
      { type: 'finish', usage, finishReason: 'length' },
    ];
    mockStream(events);
    const result = await chatCompletion({ modelName: 'test-model', messages, apiKeyId });
    mockStream(events);
    const output = await readStream(
      await chatCompletionStream({ modelName: 'test-model', messages, apiKeyId }),
    );

    expect(result.choices[0]?.finish_reason).toBe('length');
    expect(output).toContain('"finish_reason":"length"');
    expect(output).not.toContain('"finish_reason":"tool_calls"');
  });

  /** Mimics the provider: a pending read only ends on abort, then the partial usage is billed. */
  function mockAbortableStream() {
    const state = { billed: false, signal: undefined as AbortSignal | undefined };
    mocks.generateAgenticStreamByNameWithBilling.mockImplementation(
      (
        _model: string,
        _messages: unknown,
        _apiKeyId: string,
        options: { abortSignal: AbortSignal },
      ) => {
        state.signal = options.abortSignal;
        return Promise.resolve({
          model,
          stream: (async function* () {
            yield { type: 'text', delta: 'A' };
            await new Promise((resolve) =>
              options.abortSignal.addEventListener('abort', resolve, { once: true }),
            );
            yield { type: 'finish', usage };
            state.billed = true;
          })(),
        });
      },
    );
    return state;
  }

  it('aborts a stalled provider read and still bills when the client cancels', async () => {
    const state = mockAbortableStream();

    const reader = (
      await chatCompletionStream({ modelName: 'test-model', messages, apiKeyId })
    ).getReader();
    await reader.read();
    await reader.cancel();

    expect(state.signal?.aborted).toBe(true);
    await vi.waitFor(() => expect(state.billed).toBe(true));
  });

  it('aborts the provider request when the caller signal aborts', async () => {
    const state = mockAbortableStream();
    const clientDisconnect = new AbortController();

    const stream = await chatCompletionStream({
      modelName: 'test-model',
      messages,
      apiKeyId,
      abortSignal: clientDisconnect.signal,
    });
    clientDisconnect.abort();
    const output = await readStream(stream);

    expect(state.signal?.aborted).toBe(true);
    expect(state.billed).toBe(true);
    expect(output).toContain('"content":"A"');
  });

  it('throws errors raised before the first event instead of streaming them', async () => {
    mocks.generateAgenticStreamByNameWithBilling.mockResolvedValue({
      model,
      // eslint-disable-next-line require-yield
      stream: (async function* () {
        await Promise.reject(new Error('Provider rejected the request'));
      })(),
    });

    await expect(
      chatCompletionStream({ modelName: 'test-model', messages, apiKeyId }),
    ).rejects.toThrow('Provider rejected the request');
  });
});
