import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions.js';
import { describe, expect, it } from 'vitest';

import { convertToAiCoreMessages } from './messages';

describe('convertToAiCoreMessages', () => {
  it('converts simple string-content messages', () => {
    const input: ChatCompletionMessageParam[] = [
      { role: 'system', content: 'You are helpful.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there!' },
    ];
    const result = convertToAiCoreMessages(input);
    expect(result).toEqual([
      { role: 'system', content: 'You are helpful.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there!' },
    ]);
  });

  it('maps developer role to system', () => {
    const input: ChatCompletionMessageParam[] = [
      { role: 'developer', content: 'Internal instruction' },
    ];
    const result = convertToAiCoreMessages(input);
    expect(result[0]!.role).toBe('system');
    expect(result[0]!.content).toBe('Internal instruction');
  });

  it('filters out unsupported roles (function)', () => {
    const input: ChatCompletionMessageParam[] = [
      { role: 'user', content: 'Hello' },
      { role: 'function', content: 'function result', name: 'legacy' },
    ];
    const result = convertToAiCoreMessages(input);
    expect(result).toHaveLength(1);
    expect(result[0]!.role).toBe('user');
  });

  it('converts assistant tool calls and tool results', () => {
    const input: ChatCompletionMessageParam[] = [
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
      { role: 'tool', content: [{ type: 'text', text: '3 °C' }], tool_call_id: 'call_1' },
    ];
    const result = convertToAiCoreMessages(input);
    expect(result).toEqual([
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'call_1', name: 'get_weather', arguments: '{"city":"Munich"}' }],
      },
      { role: 'tool', content: '3 °C', toolCallId: 'call_1' },
    ]);
  });

  it('keeps image attachments of assistant messages with tool calls', () => {
    const input = [
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'Looking at it' },
          { type: 'image_url', image_url: { url: 'https://example.com/photo.png' } },
        ],
        tool_calls: [
          { id: 'call_1', type: 'function', function: { name: 'zoom', arguments: '{}' } },
        ],
      },
    ] as ChatCompletionMessageParam[];
    expect(convertToAiCoreMessages(input)).toEqual([
      {
        role: 'assistant',
        content: 'Looking at it',
        attachments: [
          { type: 'image', url: 'https://example.com/photo.png', contentType: 'image/png' },
        ],
        toolCalls: [{ id: 'call_1', name: 'zoom', arguments: '{}' }],
      },
    ]);
  });

  it('handles multi-part content with text parts', () => {
    const input: ChatCompletionMessageParam[] = [
      {
        role: 'user',
        content: [
          { type: 'text', text: 'First part' },
          { type: 'text', text: 'Second part' },
        ],
      },
    ];
    const result = convertToAiCoreMessages(input);
    expect(result[0]!.content).toBe('First part\nSecond part');
  });

  it('extracts image attachments from image_url parts', () => {
    const input: ChatCompletionMessageParam[] = [
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Describe this' },
          { type: 'image_url', image_url: { url: 'https://example.com/photo.jpg' } },
        ],
      },
    ];
    const result = convertToAiCoreMessages(input);
    expect(result[0]!.content).toBe('Describe this');
    expect(result[0]!.attachments).toHaveLength(1);
    expect(result[0]!.attachments![0]).toEqual({
      type: 'image',
      url: 'https://example.com/photo.jpg',
      contentType: 'image/jpeg',
    });
  });

  it('infers content type from data URL', () => {
    const dataUrl = 'data:image/webp;base64,UklGR...';
    const input: ChatCompletionMessageParam[] = [
      {
        role: 'user',
        content: [{ type: 'image_url', image_url: { url: dataUrl } }],
      },
    ];
    const result = convertToAiCoreMessages(input);
    expect(result[0]!.attachments![0]!.contentType).toBe('image/webp');
  });

  it('falls back to image/png for unknown image extensions', () => {
    const input: ChatCompletionMessageParam[] = [
      {
        role: 'user',
        content: [{ type: 'image_url', image_url: { url: 'https://example.com/image.bmp' } }],
      },
    ];
    const result = convertToAiCoreMessages(input);
    expect(result[0]!.attachments![0]!.contentType).toBe('image/png');
  });

  it('returns empty array for empty input', () => {
    expect(convertToAiCoreMessages([])).toEqual([]);
  });
});
