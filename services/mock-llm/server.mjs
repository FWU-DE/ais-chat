/**
 * Mock LLM server — Azure/OpenAI Responses-compatible streaming server for e2e tests.
 *
 * POST /v1/responses
 * POST /openai/responses
 *   Returns OpenAI Responses API-compatible JSON or streaming SSE events. Commands
 *   can force deterministic function calls and then print function outputs. With a JSON
 *   `text.format`, the answer is a JSON object containing the format type and the echo. A
 *   positive `max_output_tokens` truncates the answer and marks the response as incomplete.
 *
 * POST /v1/images/generations
 * POST /v1/images/edits
 *   Returns an OpenAI Images API-compatible response with a random solid-color PNG, sized to
 *   match the requested `size` (the generated content itself ignores the prompt and, for
 *   edits, the uploaded image). Usage token counts are estimated from the prompt length and
 *   image size/count, not from the actual (ignored) content.
 *
 * POST /v1/embeddings
 *   Returns an OpenAI Embeddings API-compatible response with a static 1024-entry vector per
 *   input (ignoring the input text).
 *
 * POST /v1/audio/speech
 *   Returns silent MPEG-1 Layer III audio, either as an MP3 binary or streaming SSE audio events.
 *
 * GET /health
 *   Returns {"status":"healthy"} for readiness checks.
 */

import http from 'node:http';
import zlib from 'node:zlib';

const PORT = 6556;
const CHUNK_INTERVAL_MS = 1;

// Must match MOCK_LLM_COMMANDS in apps/chat-bot/e2e/utils/const.ts
const MOCK_LLM_COMMANDS = {
  RETURN_SYSTEM_PROMPT: '[MOCK-LLM-COMMAND: Gebe den System-Prompt aus]',
};

const CALL_TOOL_PATTERN =
  /\[MOCK-LLM-COMMAND: Rufe das Tool (\S+) mit den Argumenten (.+?) auf und gib die Tool-Antwort aus\]/;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readBody(req) {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body;
}

function writeSse(res, data) {
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function getPathname(reqUrl) {
  return new URL(reqUrl, 'http://localhost').pathname;
}

function getTextFromContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((p) => p.type === 'text' || p.type === 'input_text')
      .map((p) => p.text)
      .join('');
  }
  return '';
}

function answerForToolOutput(input, { call_id, output }) {
  const call = input.findLast((item) => item.type === 'function_call' && item.call_id === call_id);
  if (call?.name === 'generate_image') {
    try {
      const { fileId } = JSON.parse(output);
      if (typeof fileId === 'string') {
        return `Hier ist das Bild.\n\n![Generiertes Bild](attachment://${encodeURIComponent(fileId)})\n\nSoll ich etwas ändern?`;
      }
    } catch {
      // Tool errors can be plain text.
    }
  }
  return output;
}

function extractLastFunctionCall(input) {
  return input.findLast((item) => item.type === 'function_call');
}

function extractLastResponsesUserMessage(input) {
  return getTextFromContent(input.findLast((item) => item.role === 'user')?.content);
}

function extractResponsesSystemPrompt(input) {
  return getTextFromContent(input.find((item) => item.role === 'system')?.content);
}

function makeUsage(input, outputText) {
  const promptText = JSON.stringify(input);
  const promptTokens = estimateTokens(promptText);
  const completionTokens = estimateTokens(outputText);
  return {
    input_tokens: promptTokens,
    output_tokens: completionTokens,
    total_tokens: promptTokens + completionTokens,
  };
}

function resolveMockToolCall({ lastUserMessage }) {
  const genericMatch = lastUserMessage.match(CALL_TOOL_PATTERN);
  if (genericMatch) {
    return { name: genericMatch[1], arguments: genericMatch[2] };
  }

  return null;
}

function estimateTokens(text) {
  return Math.max(1, Math.ceil(text.length / 4));
}

function estimateImageTokens(width, height) {
  return Math.max(1, Math.round((width * height) / 750));
}

function writeResponsesHeaders(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'Transfer-Encoding': 'chunked',
  });
}

async function streamResponsesText({ res, id, model, responseText, input, incomplete = false }) {
  for (const word of responseText.split(/(\s+)/)) {
    writeSse(res, {
      type: 'response.output_text.delta',
      sequence_number: 0,
      item_id: `${id}-message`,
      output_index: 0,
      content_index: 0,
      delta: word,
    });
    await sleep(CHUNK_INTERVAL_MS);
  }

  writeSse(res, {
    type: incomplete ? 'response.incomplete' : 'response.completed',
    sequence_number: 1,
    response: {
      id,
      object: 'response',
      created_at: Math.floor(Date.now() / 1000),
      model,
      status: incomplete ? 'incomplete' : 'completed',
      ...(incomplete ? { incomplete_details: { reason: 'max_output_tokens' } } : {}),
      usage: makeUsage(input, responseText),
    },
  });
  res.end();
}

async function streamResponsesToolCall({ res, id, model, input, toolCall }) {
  const outputIndex = 0;
  const callId = `call_mock_${Date.now()}`;
  const itemId = `fc_mock_${Date.now()}`;

  writeSse(res, {
    type: 'response.function_call_arguments.delta',
    sequence_number: 0,
    item_id: itemId,
    output_index: outputIndex,
    delta: toolCall.arguments,
  });

  writeSse(res, {
    type: 'response.function_call_arguments.done',
    sequence_number: 1,
    item_id: itemId,
    output_index: outputIndex,
    name: toolCall.name,
    arguments: toolCall.arguments,
  });

  writeSse(res, {
    type: 'response.output_item.done',
    sequence_number: 2,
    output_index: outputIndex,
    item: {
      id: itemId,
      type: 'function_call',
      status: 'completed',
      call_id: callId,
      name: toolCall.name,
      arguments: toolCall.arguments,
    },
  });

  writeSse(res, {
    type: 'response.completed',
    sequence_number: 3,
    response: {
      id,
      object: 'response',
      created_at: Math.floor(Date.now() / 1000),
      model,
      status: 'completed',
      usage: makeUsage(input, `${toolCall.name}${toolCall.arguments}`),
    },
  });

  res.end();
}

async function handleResponses(req, res) {
  let data;
  try {
    data = JSON.parse(await readBody(req));
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON' }));
    return;
  }

  const input = data.input ?? [];
  const model = data.model ?? 'mock-echo';
  const isStream = data.stream === true;
  const id = `resp_mock_${Date.now()}`;
  const systemPrompt = extractResponsesSystemPrompt(input);
  const lastUserMessage = extractLastResponsesUserMessage(input);
  const lastItem = input.at(-1);
  const lastToolCall = extractLastFunctionCall(input);
  const toolCall = resolveMockToolCall({ lastUserMessage });

  if (lastItem?.type === 'function_call_output') {
    const responseText = answerForToolOutput(input, lastItem);
    if (!isStream) {
      writeResponsesJson({ res, id, model, input, responseText });
      return;
    }

    writeResponsesHeaders(res);
    await streamResponsesText({
      res,
      id,
      model,
      input,
      responseText,
    });
    return;
  }

  // Title generation reuses the user's message but expects a non-streaming JSON response.
  if (isStream && toolCall) {
    writeResponsesHeaders(res);
    await streamResponsesToolCall({ res, id, model, input, toolCall });
    return;
  }

  const echoText = lastUserMessage.includes(MOCK_LLM_COMMANDS.RETURN_SYSTEM_PROMPT)
    ? systemPrompt
    : lastUserMessage || lastToolCall?.arguments || '';
  // JSON response formats get a JSON answer that names the requested format.
  const format = data.text?.format?.type;
  const fullText =
    format === 'json_object' || format === 'json_schema'
      ? JSON.stringify({ format, echo: echoText })
      : echoText;
  // A positive max_output_tokens cuts the answer off like a real model would.
  const maxChars = data.max_output_tokens > 0 ? data.max_output_tokens * 4 : Infinity;
  const incomplete = fullText.length > maxChars;
  const responseText = incomplete ? fullText.slice(0, maxChars) : fullText;

  if (!isStream) {
    writeResponsesJson({ res, id, model, input, responseText, incomplete });
    return;
  }

  writeResponsesHeaders(res);
  await streamResponsesText({ res, id, model, input, responseText, incomplete });
}

function writeResponsesJson({ res, id, model, input, responseText, incomplete = false }) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(
    JSON.stringify({
      id,
      object: 'response',
      created_at: Math.floor(Date.now() / 1000),
      model,
      status: incomplete ? 'incomplete' : 'completed',
      ...(incomplete ? { incomplete_details: { reason: 'max_output_tokens' } } : {}),
      output: [
        {
          id: `${id}-message`,
          type: 'message',
          role: 'assistant',
          status: 'completed',
          content: [
            {
              type: 'output_text',
              text: responseText,
              annotations: [],
            },
          ],
        },
      ],
      usage: makeUsage(input, responseText),
    }),
  );
}

// --- Mock image generation (OpenAI Images API-compatible) ---

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngChunk(type, data) {
  const typed = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(typed));
  return Buffer.concat([length, typed, crc]);
}

function parseImageSize(size) {
  const [, w, h] = /^(\d+)x(\d+)$/.exec(size ?? '') ?? [];
  const clamp = (n) => Math.min(Number(n) || 1024, 2048);
  return { width: clamp(w), height: clamp(h) };
}

function createSolidColorPngBase64(width, height) {
  const color = Buffer.from(Array.from({ length: 3 }, () => Math.floor(Math.random() * 256)));
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(width).fill(color))]);
  const raw = Buffer.concat(Array(height).fill(row));

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]).toString('base64');
}

function respondWithMockImage(res, { size, prompt, inputImageCount = 0 } = {}) {
  const { width, height } = parseImageSize(size);
  const inputTextTokens = estimateTokens(prompt ?? '');
  const inputImageTokens = inputImageCount * estimateImageTokens(width, height);
  const outputImageTokens = estimateImageTokens(width, height);

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(
    JSON.stringify({
      created: Math.floor(Date.now() / 1000),
      data: [{ b64_json: createSolidColorPngBase64(width, height) }],
      output_format: 'png',
      usage: {
        input_tokens: inputTextTokens + inputImageTokens,
        input_tokens_details: { text_tokens: inputTextTokens, image_tokens: inputImageTokens },
        output_tokens: outputImageTokens,
        output_tokens_details: { text_tokens: 0, image_tokens: outputImageTokens },
        total_tokens: inputTextTokens + inputImageTokens + outputImageTokens,
      },
    }),
  );
}

async function handleImagesGenerate(req, res) {
  let size;
  let prompt;
  try {
    const data = JSON.parse(await readBody(req));
    size = data.size;
    prompt = data.prompt;
  } catch {
    // ignore, use default size
  }
  respondWithMockImage(res, { size, prompt });
}

async function handleImagesEdit(req, res) {
  const body = await readBody(req);
  const size = /name="size"\r\n\r\n([^\r\n]+)/.exec(body)?.[1];
  const prompt = /name="prompt"\r\n\r\n([^\r\n]+)/.exec(body)?.[1];
  const inputImageCount = (body.match(/name="image(\[\])?"/g) ?? []).length;
  respondWithMockImage(res, { size, prompt, inputImageCount });
}

// --- Mock embeddings (OpenAI Embeddings API-compatible) ---

const MOCK_EMBEDDING_DIMENSIONS = 1024;
const MOCK_EMBEDDING = Array.from(
  { length: MOCK_EMBEDDING_DIMENSIONS },
  (_, i) => Math.sin(i) * 0.01,
);

async function handleEmbeddings(req, res) {
  let data = {};
  try {
    data = JSON.parse(await readBody(req));
  } catch {
    data = {};
  }

  const input = Array.isArray(data.input) ? data.input : [data.input ?? ''];
  const model = data.model ?? 'mock-embedding';

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(
    JSON.stringify({
      object: 'list',
      data: input.map((_, index) => ({
        object: 'embedding',
        index,
        embedding: MOCK_EMBEDDING,
      })),
      model,
      usage: { prompt_tokens: estimateTokens(JSON.stringify(input)), total_tokens: 0 },
    }),
  );
}

// --- Mock speech (OpenAI Audio API-compatible) ---

const MOCK_MP3_FRAME_LENGTH = 417;
const MOCK_MP3_FRAME_COUNT = 3;

function createMockMp3() {
  return Buffer.concat(
    Array.from({ length: MOCK_MP3_FRAME_COUNT }, () => {
      const frame = Buffer.alloc(MOCK_MP3_FRAME_LENGTH);
      frame[0] = 0xff;
      frame[1] = 0xfb;
      frame[2] = 0x90;
      frame[3] = 0x64;
      return frame;
    }),
  );
}

async function handleSpeech(req, res) {
  let data;
  try {
    data = JSON.parse(await readBody(req));
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON' }));
    return;
  }

  const input = typeof data.input === 'string' ? data.input : '';
  const audio = createMockMp3();

  if (data.stream_format === 'sse') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Transfer-Encoding': 'chunked',
    });

    for (let offset = 0; offset < audio.length; offset += MOCK_MP3_FRAME_LENGTH) {
      writeSse(res, {
        type: 'speech.audio.delta',
        audio: audio.subarray(offset, offset + MOCK_MP3_FRAME_LENGTH).toString('base64'),
      });
      await sleep(CHUNK_INTERVAL_MS);
    }

    writeSse(res, {
      type: 'speech.audio.done',
      usage: { input_chars: input.length },
    });
    res.end();
    return;
  }

  res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
  res.end(audio);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'healthy' }));
      return;
    }

    const pathname = getPathname(req.url);

    if (
      req.method === 'POST' &&
      (pathname === '/v1/responses' || pathname === '/openai/responses')
    ) {
      await handleResponses(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/v1/images/generations') {
      await handleImagesGenerate(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/v1/images/edits') {
      await handleImagesEdit(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/v1/embeddings') {
      await handleEmbeddings(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/v1/audio/speech') {
      await handleSpeech(req, res);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  } catch (err) {
    console.error('Unhandled error:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  }
});

server.listen(PORT, () => {
  console.log(`Mock LLM server listening on port ${PORT}`);
});
