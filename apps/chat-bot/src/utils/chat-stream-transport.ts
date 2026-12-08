export const CHAT_MESSAGE_ID_HEADER = 'X-Chat-Message-Id';

export function encodeChatStreamFrame(chunk: string): string {
  return `${JSON.stringify(chunk)}\n`;
}

/**
 * Splits an NDJSON body into text chunks. Partial lines are buffered until their newline arrives,
 * and a body that ends mid-frame is rejected.
 */
export function createChatStreamDecoder() {
  const decoder = new TextDecoder();
  let pending = '';

  function decodeLines(value: Uint8Array | undefined, done: boolean): string[] {
    pending += decoder.decode(value, { stream: !done });
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';

    const chunks: string[] = [];
    for (const line of lines) {
      if (line.length === 0) {
        continue;
      }
      const parsed: unknown = JSON.parse(line);
      if (typeof parsed !== 'string') {
        throw new Error('Invalid chat stream frame');
      }
      chunks.push(parsed);
    }

    if (done && pending.length > 0) {
      throw new Error('Incomplete chat stream frame');
    }
    return chunks;
  }

  return { decodeLines };
}
