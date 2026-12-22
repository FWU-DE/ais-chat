import { expect, test } from '@playwright/test';

import { authorizationHeader, getModel, getTextModel } from '../utils/api.js';

test.describe('POST /v1/chat/completions', () => {
  test.describe('Non-streaming', () => {
    test('returns 401 without authentication', { tag: '@smoke' }, async ({ request }) => {
      const response = await request.post('/v1/chat/completions', {
        data: {
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: 'Hello' }],
          stream: false,
        },
      });

      expect(response.status()).toBe(401);
    });

    test('returns 400 for invalid request body', { tag: '@smoke' }, async ({ request }) => {
      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: { invalid: 'body' },
      });

      expect(response.status()).toBe(400);
      const body = await response.json();
      expect(body).toHaveProperty('error');
    });

    test('returns a chat completion response', { tag: '@smoke' }, async ({ request }) => {
      const textModel = await getModel(request, 'mock-echo-1');

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [{ role: 'user', content: 'Reply with exactly: hello' }],
          max_tokens: 200,
          temperature: 0.1,
          stream: false,
        },
      });

      expect(response.status()).toBe(200);
      const body = await response.json();

      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('choices');
      expect(Array.isArray(body.choices)).toBe(true);
      expect(body.choices.length).toBeGreaterThan(0);
      expect(body.choices[0]).toHaveProperty('message');
      expect(body.choices[0].message).toHaveProperty('content');
      expect(typeof body.choices[0].message.content).toBe('string');
      expect(body.choices[0].message.content.length).toBeGreaterThan(0);

      // Usage should be present
      expect(body).toHaveProperty('usage');
      expect(body.usage).toHaveProperty('prompt_tokens');
      expect(body.usage).toHaveProperty('completion_tokens');
      expect(body.usage).toHaveProperty('total_tokens');
    });

    test('returns a successful response when sending temperature to gpt-5-mini', async ({
      request,
    }) => {
      const gpt5MiniModel = await getModel(request, 'gpt-5-mini');

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: gpt5MiniModel.name,
          messages: [{ role: 'user', content: 'Reply with exactly: hello' }],
          max_tokens: 200,
          temperature: 0.1,
          stream: false,
        },
      });

      expect(response.status()).toBe(200);
      const body = await response.json();

      expect(body).toHaveProperty('choices');
      expect(Array.isArray(body.choices)).toBe(true);
      expect(body.choices.length).toBeGreaterThan(0);
      expect(body.choices[0]).toHaveProperty('message');
      expect(body.choices[0].message).toHaveProperty('content');
    });

    test('returns a successful empty response for max_tokens: 0', async ({ request }) => {
      const textModel = await getTextModel(request);

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [{ role: 'user', content: 'Reply with exactly: hello' }],
          max_tokens: 0,
          temperature: 0.1,
          stream: false,
        },
      });

      expect(response.status()).toBe(200);
    });
  });

  test.describe('Streaming', () => {
    test('returns a streamed response', { tag: '@smoke' }, async ({ request }) => {
      const textModel = await getModel(request, 'mock-echo-1');

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [{ role: 'user', content: 'Reply with exactly: hello' }],
          max_tokens: 200,
          temperature: 0.1,
          stream: true,
        },
      });

      expect(response.status()).toBe(200);

      const responseBody = await response.text();

      // Streaming responses consist of "data: {...}\n" lines ending with [DONE]
      expect(responseBody).toContain('data:');
      expect(responseBody).toContain('[DONE]');

      // Parse individual SSE chunks
      const dataLines = responseBody
        .split('\n')
        .filter((line: string) => line.startsWith('data:'))
        .map((line: string) => line.replace('data: ', '').trim())
        .filter((line: string) => line !== '' && line !== '[DONE]');

      expect(dataLines.length).toBeGreaterThan(0);

      // Each chunk should be valid JSON with the expected structure
      for (const line of dataLines) {
        const chunk = JSON.parse(line);
        expect(chunk).toHaveProperty('id');
        expect(chunk).toHaveProperty('choices');
        expect(Array.isArray(chunk.choices)).toBe(true);
      }

      // At least one content chunk should have delta content
      const contentChunks = dataLines
        .map((line: string) => JSON.parse(line))
        .filter(
          (chunk: { choices: { delta: { content?: string } }[] }) =>
            chunk.choices?.[0]?.delta?.content,
        );
      expect(contentChunks.length).toBeGreaterThan(0);
    });

    test('returns a successful empty stream for max_tokens: 0', async ({ request }) => {
      const textModel = await getTextModel(request);

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [{ role: 'user', content: 'Reply with exactly: hello' }],
          max_tokens: 0,
          temperature: 0.1,
          stream: true,
        },
      });

      expect(response.status()).toBe(200);

      const responseBody = await response.text();

      expect(responseBody).toContain('[DONE]');
    });
  });

  test.describe('Tools', { tag: '@smoke' }, () => {
    const tools = [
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

    test('returns client-defined tool calls and accepts tool results', async ({ request }) => {
      const textModel = await getModel(request, 'mock-echo-1');
      const userMessage = { role: 'user', content: toolCallPrompt };

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: { model: textModel.name, messages: [userMessage], tools },
      });

      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.choices[0].finish_reason).toBe('tool_calls');
      const assistantMessage = body.choices[0].message;
      expect(assistantMessage.tool_calls).toHaveLength(1);
      expect(assistantMessage.tool_calls[0]).toMatchObject({
        type: 'function',
        function: { name: 'get_weather', arguments: '{"city":"Munich"}' },
      });
      expect(body.usage).toHaveProperty('total_tokens');

      const followUp = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [
            userMessage,
            assistantMessage,
            {
              role: 'tool',
              tool_call_id: assistantMessage.tool_calls[0].id,
              content: 'Sunny, 3 °C',
            },
          ],
          tools,
        },
      });

      expect(followUp.status()).toBe(200);
      const followUpBody = await followUp.json();
      expect(followUpBody.choices[0].finish_reason).toBe('stop');
      expect(followUpBody.choices[0].message.content).toContain('Sunny, 3 °C');
    });

    test('streams client-defined tool calls', async ({ request }) => {
      const textModel = await getModel(request, 'mock-echo-1');

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [{ role: 'user', content: toolCallPrompt }],
          tools,
          stream: true,
        },
      });

      expect(response.status()).toBe(200);
      const chunks = (await response.text())
        .split('\n')
        .filter((line: string) => line.startsWith('data:'))
        .map((line: string) => line.replace('data: ', '').trim())
        .filter((line: string) => line !== '' && line !== '[DONE]')
        .map((line: string) => JSON.parse(line));

      const toolCallDeltas = chunks.flatMap(
        (chunk: { choices: { delta: { tool_calls?: unknown[] } }[] }) =>
          chunk.choices[0]?.delta.tool_calls ?? [],
      );
      expect(toolCallDeltas).toEqual([
        expect.objectContaining({
          index: 0,
          type: 'function',
          function: { name: 'get_weather', arguments: '{"city":"Munich"}' },
        }),
      ]);
      expect(chunks.at(-1).choices[0].finish_reason).toBe('tool_calls');
    });
  });

  test.describe('OpenAI compatibility', { tag: '@smoke' }, () => {
    function parseChunks(body: string) {
      return body
        .split('\n')
        .filter((line: string) => line.startsWith('data:'))
        .map((line: string) => line.replace('data: ', '').trim())
        .filter((line: string) => line !== '' && line !== '[DONE]')
        .map((line: string) => JSON.parse(line));
    }

    test('answers with JSON for a json_schema response format', async ({ request }) => {
      const textModel = await getModel(request, 'mock-echo-1');

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [{ role: 'user', content: 'What is the capital of France?' }],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'answer',
              strict: true,
              schema: {
                type: 'object',
                properties: { capital: { type: 'string' } },
                required: ['capital'],
                additionalProperties: false,
              },
            },
          },
        },
      });

      expect(response.status()).toBe(200);
      const body = (await response.json()) as { choices: { message: { content: string } }[] };
      expect(JSON.parse(body.choices[0]!.message.content)).toMatchObject({ format: 'json_schema' });
    });

    test('reports a truncated answer with finish_reason length', async ({ request }) => {
      const textModel = await getModel(request, 'mock-echo-1');

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [{ role: 'user', content: 'Please repeat this sentence. '.repeat(20) }],
          max_completion_tokens: 16,
        },
      });

      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.choices[0].finish_reason).toBe('length');
    });

    test('calls the tool named in tool_choice', async ({ request }) => {
      const textModel = await getModel(request, 'mock-echo-1');

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [
            {
              role: 'user',
              content:
                '[MOCK-LLM-COMMAND: Rufe das Tool get_weather mit den Argumenten {"city":"Munich"} auf und gib die Tool-Antwort aus]',
            },
          ],
          tools: [
            {
              type: 'function',
              function: {
                name: 'get_weather',
                parameters: { type: 'object', properties: { city: { type: 'string' } } },
              },
            },
          ],
          tool_choice: { type: 'function', function: { name: 'get_weather' } },
          parallel_tool_calls: false,
        },
      });

      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.choices[0].finish_reason).toBe('tool_calls');
      expect(body.choices[0].message.tool_calls[0].function.name).toBe('get_weather');
    });

    test('rejects a forced tool choice without a matching tool', async ({ request }) => {
      const messages = [{ role: 'user', content: 'Hello' }];

      const required = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: { model: 'mock-echo-1', messages, tool_choice: 'required' },
      });
      const unknownFunction = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: 'mock-echo-1',
          messages,
          tools: [{ type: 'function', function: { name: 'get_weather' } }],
          tool_choice: { type: 'function', function: { name: 'get_time' } },
        },
      });

      expect(required.status()).toBe(400);
      expect(unknownFunction.status()).toBe(400);
    });

    test('streams the usage in a last chunk when include_usage is set', async ({ request }) => {
      const textModel = await getModel(request, 'mock-echo-1');

      const response = await request.post('/v1/chat/completions', {
        headers: authorizationHeader,
        data: {
          model: textModel.name,
          messages: [{ role: 'user', content: 'Hello' }],
          stream: true,
          stream_options: { include_usage: true },
        },
      });

      expect(response.status()).toBe(200);
      const chunks = parseChunks(await response.text());
      expect(chunks.at(-2).choices[0].finish_reason).toBe('stop');
      expect(chunks.at(-1)).toMatchObject({ choices: [] });
      expect(chunks.at(-1).usage).toHaveProperty('total_tokens');
    });
  });
});
