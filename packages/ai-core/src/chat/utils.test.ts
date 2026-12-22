import { describe, expect, it } from 'vitest';

import { toolParameters } from './tool-parameters';
import type { Message, ToolDefinition } from './types';
import { toOpenAIChatTools, toOpenAIResponsesInput, toOpenAITools } from './utils';

describe('toOpenAIResponsesInput', () => {
  it('converts simple text messages', () => {
    const messages: Message[] = [
      { role: 'system', content: 'You are helpful.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi!' },
    ];

    expect(toOpenAIResponsesInput(messages)).toEqual([
      { role: 'system', content: 'You are helpful.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi!' },
    ]);
  });

  it('skips empty assistant messages from failed generations', () => {
    const messages: Message[] = [
      { role: 'user', content: 'First question' },
      { role: 'assistant', content: '' },
      { role: 'user', content: 'Second question' },
    ];

    expect(toOpenAIResponsesInput(messages)).toEqual([
      { role: 'user', content: 'First question' },
      { role: 'user', content: 'Second question' },
    ]);
  });

  it('keeps tool calls of an assistant message without text', () => {
    const messages: Message[] = [
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'call-1', name: 'web_search', arguments: '{"query":"AIS.chat"}' }],
      },
      { role: 'tool', content: 'result', toolCallId: 'call-1' },
    ];

    expect(toOpenAIResponsesInput(messages)).toEqual([
      {
        type: 'function_call',
        status: 'completed',
        arguments: '{"query":"AIS.chat"}',
        call_id: 'call-1',
        name: 'web_search',
      },
      {
        type: 'function_call_output',
        call_id: 'call-1',
        output: 'result',
        status: 'completed',
      },
    ]);
  });

  it('keeps image attachments of an assistant message with tool calls', () => {
    const messages: Message[] = [
      {
        role: 'assistant',
        content: 'Looking at it',
        attachments: [
          { type: 'image', url: 'https://example.com/a.png', contentType: 'image/png' },
        ],
        toolCalls: [{ id: 'call-1', name: 'zoom', arguments: '{}' }],
      },
    ];

    expect(toOpenAIResponsesInput(messages)).toEqual([
      {
        role: 'assistant',
        content: [
          { type: 'input_text', text: 'Looking at it' },
          { type: 'input_image', image_url: 'https://example.com/a.png', detail: 'auto' },
        ],
      },
      {
        type: 'function_call',
        status: 'completed',
        arguments: '{}',
        call_id: 'call-1',
        name: 'zoom',
      },
    ]);
  });

  it('keeps empty user messages', () => {
    const messages: Message[] = [{ role: 'user', content: '' }];

    expect(toOpenAIResponsesInput(messages)).toEqual([{ role: 'user', content: '' }]);
  });
});

describe('tool strict mode', () => {
  const tools: ToolDefinition[] = [
    { name: 'built_in', description: 'Built-in', parameters: toolParameters({}) },
    {
      name: 'external',
      description: 'Client-defined',
      parameters: { type: 'object', properties: { city: { type: 'string' } } },
      strict: false,
    },
  ];

  it('keeps built-in tools strict and respects the strict flag of external tools', () => {
    expect(toOpenAITools(tools)?.map((tool) => tool.type === 'function' && tool.strict)).toEqual([
      true,
      false,
    ]);
    expect(
      toOpenAIChatTools(tools)?.map((tool) => tool.type === 'function' && tool.function.strict),
    ).toEqual([true, false]);
  });
});
