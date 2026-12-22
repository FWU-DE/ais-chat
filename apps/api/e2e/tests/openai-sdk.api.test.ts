import { expect, test } from '@playwright/test';
import type OpenAI from 'openai';

import { getEmbeddingModel, getImageModel } from '../utils/api';
import { isMp3Audio } from '../utils/audio';
import { createOpenAIClient } from '../utils/openai-client';

const textModel = 'mock-echo-1';
const tools: OpenAI.Chat.Completions.ChatCompletionFunctionTool[] = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Returns the current weather for a city',
      parameters: {
        type: 'object',
        properties: { city: { type: 'string' } },
        required: ['city'],
      },
    },
  },
];
const toolCallPrompt =
  '[MOCK-LLM-COMMAND: Rufe das Tool get_weather mit den Argumenten {"city":"Munich"} auf und gib die Tool-Antwort aus]';
const expectedToolCall = {
  type: 'function',
  function: { name: 'get_weather', arguments: '{"city":"Munich"}' },
};

test.describe('OpenAI SDK compatibility', { tag: '@smoke' }, () => {
  test('creates a chat completion', async ({ baseURL }) => {
    const client = createOpenAIClient(baseURL);

    const completion = await client.chat.completions.create({
      model: textModel,
      messages: [{ role: 'user', content: 'Hello' }],
    });

    expect(completion.choices[0]?.finish_reason).toBe('stop');
    expect(completion.choices[0]?.message.content).toBeTruthy();
    expect(completion.usage?.total_tokens).toBeGreaterThan(0);
  });

  test('streams a chat completion', async ({ baseURL }) => {
    const client = createOpenAIClient(baseURL);

    const completion = await client.chat.completions
      .stream({ model: textModel, messages: [{ role: 'user', content: 'Hello' }] })
      .finalChatCompletion();

    expect(completion.choices[0]?.finish_reason).toBe('stop');
    expect(completion.choices[0]?.message.content).toBeTruthy();
  });

  test('round-trips a client-defined tool call', async ({ baseURL }) => {
    const client = createOpenAIClient(baseURL);
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: 'user', content: toolCallPrompt },
    ];

    const toolCallCompletion = await client.chat.completions.create({
      model: textModel,
      messages,
      tools,
    });

    const assistantMessage = toolCallCompletion.choices[0]!.message;
    expect(toolCallCompletion.choices[0]?.finish_reason).toBe('tool_calls');
    expect(assistantMessage.tool_calls).toEqual([expect.objectContaining(expectedToolCall)]);

    const answer = await client.chat.completions.create({
      model: textModel,
      messages: [
        ...messages,
        assistantMessage,
        { role: 'tool', tool_call_id: assistantMessage.tool_calls![0]!.id, content: 'Sunny, 3 °C' },
      ],
      tools,
    });

    expect(answer.choices[0]?.finish_reason).toBe('stop');
    expect(answer.choices[0]?.message.content).toContain('Sunny, 3 °C');
  });

  test('streams a client-defined tool call', async ({ baseURL }) => {
    const client = createOpenAIClient(baseURL);

    const completion = await client.chat.completions
      .stream({ model: textModel, messages: [{ role: 'user', content: toolCallPrompt }], tools })
      .finalChatCompletion();

    expect(completion.choices[0]?.finish_reason).toBe('tool_calls');
    expect(completion.choices[0]?.message.tool_calls).toEqual([
      expect.objectContaining(expectedToolCall),
    ]);
  });

  test('creates float embeddings', async ({ baseURL, request }) => {
    const client = createOpenAIClient(baseURL);
    const model = await getEmbeddingModel(request);

    const response = await client.embeddings.create({
      model: model.name,
      input: ['The quick brown fox jumps over the lazy dog'],
      encoding_format: 'float',
    });

    expect(response.data[0]?.embedding.length).toBeGreaterThan(0);
    expect(typeof response.data[0]?.embedding[0]).toBe('number');
    expect(response.usage).toHaveProperty('total_tokens');
  });

  // TODO: Support the SDK defaults in /v1/embeddings: `encoding_format: 'base64'` and string `input`
  test.skip('creates embeddings with the SDK defaults', async ({ baseURL, request }) => {
    const client = createOpenAIClient(baseURL);
    const model = await getEmbeddingModel(request);

    const response = await client.embeddings.create({
      model: model.name,
      input: 'The quick brown fox jumps over the lazy dog',
    });

    expect(response.data[0]?.embedding.length).toBeGreaterThan(0);
    expect(typeof response.data[0]?.embedding[0]).toBe('number');
  });

  test('generates an image', async ({ baseURL, request }) => {
    const client = createOpenAIClient(baseURL);
    const model = await getImageModel(request);

    const response = await client.images.generate({
      model: model.name,
      prompt: 'A simple red circle on a white background',
    });

    expect(response.data?.[0]?.b64_json?.length).toBeGreaterThan(0);
  });

  test('creates speech', async ({ baseURL }) => {
    const client = createOpenAIClient(baseURL);

    const response = await client.audio.speech.create({
      model: 'mock-speech',
      voice: 'alloy',
      input: 'Hello from the speech API',
    });
    const audio = Buffer.from(await response.arrayBuffer());

    expect(audio.length).toBeGreaterThan(1000);
    expect(isMp3Audio(audio)).toBe(true);
  });
});
