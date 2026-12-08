import { describe, expect, it } from 'vitest';

import { createChatStreamDecoder, encodeChatStreamFrame } from './chat-stream-transport';

const encoder = new TextEncoder();
const bytes = (text: string) => encoder.encode(text);

describe('chat stream transport', () => {
  it('round-trips a chunk through the encoder and decoder', () => {
    const decoder = createChatStreamDecoder();

    expect(decoder.decodeLines(bytes(encodeChatStreamFrame('Hallo\nWelt')), false)).toEqual([
      'Hallo\nWelt',
    ]);
  });

  it('buffers a frame that arrives split across chunks', () => {
    const decoder = createChatStreamDecoder();
    const frame = encodeChatStreamFrame('split');

    expect(decoder.decodeLines(bytes(frame.slice(0, 4)), false)).toEqual([]);
    expect(decoder.decodeLines(bytes(frame.slice(4)), false)).toEqual(['split']);
  });

  it('returns every complete frame when one chunk contains several', () => {
    const decoder = createChatStreamDecoder();
    const chunk = encodeChatStreamFrame('a') + encodeChatStreamFrame('b');

    expect(decoder.decodeLines(bytes(chunk), false)).toEqual(['a', 'b']);
  });

  it('ignores empty lines between frames', () => {
    const decoder = createChatStreamDecoder();

    expect(decoder.decodeLines(bytes('\n' + encodeChatStreamFrame('x') + '\n'), false)).toEqual([
      'x',
    ]);
  });

  it('rejects a body that ends in the middle of a frame', () => {
    const decoder = createChatStreamDecoder();

    expect(() => decoder.decodeLines(bytes('"unfinished'), true)).toThrow(
      'Incomplete chat stream frame',
    );
  });

  it('rejects frames that are not strings', () => {
    const decoder = createChatStreamDecoder();

    expect(() => decoder.decodeLines(bytes('{"type":"error"}\n'), false)).toThrow(
      'Invalid chat stream frame',
    );
  });
});
