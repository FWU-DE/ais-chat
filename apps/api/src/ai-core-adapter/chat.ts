import type {
  FinishReason,
  SafetyMessage,
  StreamEvent,
  TokenUsage,
  ToolCall,
} from '@ais-chat/ai-core';
import { checkInputSafety, generateAgenticStreamByNameWithBilling } from '@ais-chat/ai-core';
import { ResponsibleAIError } from '@ais-chat/ai-core/errors';
import type OpenAI from 'openai';
import type {
  ChatCompletionFunctionTool,
  ChatCompletionMessageParam,
  ChatCompletionNamedToolChoice,
} from 'openai/resources/chat/completions.js';
import type {
  ResponseFormatJSONObject,
  ResponseFormatJSONSchema,
  ResponseFormatText,
} from 'openai/resources/shared.js';

import { convertToAiCoreMessages } from './messages';
import {
  convertToAiCoreResponseFormat,
  convertToAiCoreToolChoice,
  convertToAiCoreTools,
  toOpenAIToolCall,
} from './tools';

type ChatCompletionArgs = {
  modelName: string;
  messages: ChatCompletionMessageParam[];
  apiKeyId: string;
  maxTokens?: number | null;
  temperature?: number;
  safetyModelName?: string;
  /** Client-defined tools. The model only requests tool calls, the client executes them. */
  tools?: ChatCompletionFunctionTool[];
  toolChoice?: 'auto' | 'none' | 'required' | ChatCompletionNamedToolChoice;
  topP?: number;
  parallelToolCalls?: boolean;
  responseFormat?: ResponseFormatText | ResponseFormatJSONObject | ResponseFormatJSONSchema;
  /** Streaming only: sends a final chunk with the token usage, as `stream_options.include_usage`. */
  includeUsage?: boolean;
  /** Aborts the upstream request, e.g. when the client disconnects; partial usage is still billed. */
  abortSignal?: AbortSignal;
};

/**
 * Non-streaming chat completion using ai-core, returning an OpenAI-compatible ChatCompletion object.
 */
export async function chatCompletion(
  args: ChatCompletionArgs,
): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  const { stream, model } = await startGeneration(args);

  let text = '';
  const toolCalls: ToolCall[] = [];
  let usage: TokenUsage | undefined;
  let finishReason: FinishReason | undefined;
  for await (const event of stream) {
    if (event.type === 'text') {
      text += event.delta;
    } else if (event.type === 'tool_call') {
      toolCalls.push(event.call);
    } else if (event.type === 'finish') {
      usage = event.usage;
      finishReason = event.finishReason;
    }
  }

  return {
    id: `chatcmpl-${crypto.randomUUID()}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: model.name,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: text || (toolCalls.length > 0 ? null : ''),
          refusal: null,
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls.map(toOpenAIToolCall) } : {}),
        },
        // A cut-off answer may contain incomplete tool calls, so `length` takes precedence
        finish_reason: finishReason ?? (toolCalls.length > 0 ? 'tool_calls' : 'stop'),
        logprobs: null,
      },
    ],
    ...(usage ? { usage: tokenUsageToOpenAI(usage) } : {}),
  };
}

/**
 * Streaming chat completion using ai-core, returning an SSE-formatted ReadableStream
 * that yields OpenAI-compatible ChatCompletionChunk JSON lines.
 */
export async function chatCompletionStream(
  args: ChatCompletionArgs,
): Promise<ReadableStream<Uint8Array>> {
  const abortController = new AbortController();
  const abortSignal = args.abortSignal
    ? AbortSignal.any([args.abortSignal, abortController.signal])
    : abortController.signal;
  const { stream, model } = await startGeneration({ ...args, abortSignal });
  const events = stream[Symbol.asyncIterator]();
  // Errors before the first event (e.g. rate limits, rejected requests) are thrown here, so the
  // route can still answer with a proper HTTP status instead of an error chunk.
  const firstEvent = await events.next();

  const encoder = new TextEncoder();
  const id = `chatcmpl-${crypto.randomUUID()}`;
  const created = Math.floor(Date.now() / 1000);
  let cancelled = false;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      // After a cancellation the stream is drained without output, so ai-core can still bill the
      // usage reported after the abort.
      const send = (chunk: OpenAI.Chat.Completions.ChatCompletionChunk) => {
        if (!cancelled) {
          // With include_usage, OpenAI sends `usage: null` on all chunks except the final one
          const payload = args.includeUsage ? { usage: null, ...chunk } : chunk;
          controller.enqueue(encoder.encode('data: ' + JSON.stringify(payload) + '\n\n'));
        }
      };
      const enqueueChunk = (
        delta: OpenAI.Chat.Completions.ChatCompletionChunk.Choice.Delta,
        finishReason: OpenAI.Chat.Completions.ChatCompletionChunk.Choice['finish_reason'] = null,
      ) => {
        send({
          id,
          object: 'chat.completion.chunk',
          created,
          model: model.name,
          choices: [{ index: 0, delta, finish_reason: finishReason }],
        });
      };

      try {
        // As in the OpenAI API, the first chunk carries the role; the SDK's stream helper requires it
        enqueueChunk({ role: 'assistant', content: '' });
        let toolCallCount = 0;
        let usage: TokenUsage | undefined;
        let finishReason: FinishReason | undefined;
        for (let result = firstEvent; !result.done; result = await events.next()) {
          const event: StreamEvent = result.value;
          let delta: OpenAI.Chat.Completions.ChatCompletionChunk.Choice.Delta;
          if (event.type === 'text') {
            delta = { content: event.delta };
          } else if (event.type === 'tool_call') {
            const { id: toolCallId, type, function: fn } = toOpenAIToolCall(event.call);
            delta = {
              tool_calls: [{ index: toolCallCount++, id: toolCallId, type, function: fn }],
            };
          } else {
            if (event.type === 'finish') {
              usage = event.usage;
              finishReason = event.finishReason;
            }
            continue;
          }
          enqueueChunk(delta);
        }

        enqueueChunk({}, finishReason ?? (toolCallCount > 0 ? 'tool_calls' : 'stop'));

        if (args.includeUsage && usage) {
          const usageChunk: OpenAI.Chat.Completions.ChatCompletionChunk = {
            id,
            object: 'chat.completion.chunk',
            created,
            model: model.name,
            choices: [],
            usage: tokenUsageToOpenAI(usage),
          };
          send(usageChunk);
        }
        if (!cancelled) controller.close();
      } catch (error) {
        if (cancelled) return;

        const isContentFilter = ResponsibleAIError.is(error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';

        const errorChunk: OpenAI.Chat.Completions.ChatCompletionChunk = isContentFilter
          ? {
              id,
              object: 'chat.completion.chunk',
              created,
              model: model.name,
              choices: [
                {
                  index: 0,
                  delta: {
                    content:
                      'Die Anfrage wurde wegen unangemessener Inhalte automatisch blockiert.',
                  },
                  finish_reason: 'content_filter',
                },
              ],
            }
          : ({
              id,
              object: 'chat.completion.chunk',
              created,
              model: model.name,
              choices: [
                {
                  index: 0,
                  delta: {
                    content: `Error in Chat Stream: ${errorMessage}`,
                  },
                  finish_reason: 'stop',
                },
              ],
              error: {
                message: errorMessage,
                code: 'unknown_error',
                type: 'error',
              },
            } as OpenAI.Chat.Completions.ChatCompletionChunk);

        send(errorChunk);
        controller.close();
      } finally {
        // Closes the upstream provider stream when the loop ended early
        await events.return(undefined);
      }
    },
    cancel() {
      cancelled = true;
      // Aborting interrupts a pending provider read, unlike `events.return()`
      abortController.abort();
    },
  });
}

/**
 * Checks the input with the safety model and starts the generation. Requests without tools also
 * use the agentic stream, so response formats and finish reasons work the same way for both.
 */
async function startGeneration({
  modelName,
  messages,
  apiKeyId,
  maxTokens,
  temperature,
  safetyModelName,
  tools,
  toolChoice,
  topP,
  parallelToolCalls,
  responseFormat,
  abortSignal,
}: ChatCompletionArgs) {
  const aiCoreMessages = convertToAiCoreMessages(messages);
  if (safetyModelName) {
    await checkAdapterInputSafety(aiCoreMessages, apiKeyId, safetyModelName);
  }
  const aiCoreTools = convertToAiCoreTools(tools);
  return generateAgenticStreamByNameWithBilling(modelName, aiCoreMessages, apiKeyId, {
    maxTokens: maxTokens ?? undefined,
    temperature,
    topP,
    ...(aiCoreTools
      ? { tools: aiCoreTools, toolChoice: convertToAiCoreToolChoice(toolChoice), parallelToolCalls }
      : {}),
    responseFormat: convertToAiCoreResponseFormat(responseFormat),
    abortSignal,
  });
}

async function checkAdapterInputSafety(
  messages: ReturnType<typeof convertToAiCoreMessages>,
  apiKeyId: string,
  safetyModelName: string,
): Promise<void> {
  const safetyMessages: SafetyMessage[] = messages
    .filter(
      (message) =>
        message.role === 'user' || message.role === 'assistant' || message.role === 'tool',
    )
    .map((message) => ({
      // Tool results are client-supplied input, so they are checked like user messages
      role: message.role === 'assistant' ? 'assistant' : 'user',
      // Tool call arguments are client-supplied too, as the client sends the whole history
      content: [message.content, ...(message.toolCalls ?? []).map((call) => call.arguments)]
        .filter(Boolean)
        .join('\n'),
      images: message.attachments,
    }));
  await checkInputSafety(safetyModelName, safetyMessages, apiKeyId);
}

function tokenUsageToOpenAI(usage: TokenUsage): OpenAI.Completions.CompletionUsage {
  return {
    prompt_tokens: usage.promptTokens,
    completion_tokens: usage.completionTokens,
    total_tokens: usage.totalTokens,
  };
}
