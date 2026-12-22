import type { SafetyMessage, TokenUsage, ToolCall } from '@ais-chat/ai-core';
import { checkInputSafety, generateAgenticStreamByNameWithBilling } from '@ais-chat/ai-core';
import { ResponsibleAIError } from '@ais-chat/ai-core/errors';
import type OpenAI from 'openai';
import type {
  ChatCompletionFunctionTool,
  ChatCompletionMessageParam,
} from 'openai/resources/chat/completions.js';

import { convertToAiCoreMessages } from './messages';
import { convertToAiCoreTools, toOpenAIToolCall } from './tools';

type ChatCompletionArgs = {
  modelName: string;
  messages: ChatCompletionMessageParam[];
  apiKeyId: string;
  maxTokens?: number | null;
  temperature?: number;
  safetyModelName?: string;
  /** Client-defined tools. The model only requests tool calls, the client executes them. */
  tools?: ChatCompletionFunctionTool[];
  toolChoice?: 'auto' | 'none' | 'required';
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
  for await (const event of stream) {
    if (event.type === 'text') {
      text += event.delta;
    } else if (event.type === 'tool_call') {
      toolCalls.push(event.call);
    } else if (event.type === 'finish') {
      usage = event.usage;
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
        finish_reason: toolCalls.length > 0 ? 'tool_calls' : 'stop',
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
  const { stream, model } = await startGeneration(args);

  const encoder = new TextEncoder();
  const id = `chatcmpl-${crypto.randomUUID()}`;
  const created = Math.floor(Date.now() / 1000);

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        let toolCallCount = 0;
        for await (const event of stream) {
          let delta: OpenAI.Chat.Completions.ChatCompletionChunk.Choice.Delta;
          if (event.type === 'text') {
            delta = { content: event.delta };
          } else if (event.type === 'tool_call') {
            const { id: toolCallId, type, function: fn } = toOpenAIToolCall(event.call);
            delta = {
              tool_calls: [{ index: toolCallCount++, id: toolCallId, type, function: fn }],
            };
          } else {
            continue;
          }
          const chunkObj: OpenAI.Chat.Completions.ChatCompletionChunk = {
            id,
            object: 'chat.completion.chunk',
            created,
            model: model.name,
            choices: [
              {
                index: 0,
                delta,
                finish_reason: null,
              },
            ],
          };
          controller.enqueue(encoder.encode('data: ' + JSON.stringify(chunkObj) + '\n\n'));
        }

        // Final chunk with finish_reason
        const doneChunk: OpenAI.Chat.Completions.ChatCompletionChunk = {
          id,
          object: 'chat.completion.chunk',
          created,
          model: model.name,
          choices: [
            {
              index: 0,
              delta: {},
              finish_reason: toolCallCount > 0 ? 'tool_calls' : 'stop',
            },
          ],
        };
        controller.enqueue(encoder.encode('data: ' + JSON.stringify(doneChunk) + '\n\n'));
        controller.close();
      } catch (error) {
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

        controller.enqueue(encoder.encode('data: ' + JSON.stringify(errorChunk) + '\n\n'));
        controller.close();
      }
    },
  });
}

/**
 * Checks the input with the safety model and starts the generation. Requests without tools are
 * agentic streams too; they just never yield tool calls.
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
}: ChatCompletionArgs) {
  const aiCoreMessages = convertToAiCoreMessages(messages);
  if (safetyModelName) {
    await checkAdapterInputSafety(aiCoreMessages, apiKeyId, safetyModelName);
  }
  const aiCoreTools = convertToAiCoreTools(tools);
  return generateAgenticStreamByNameWithBilling(modelName, aiCoreMessages, apiKeyId, {
    maxTokens: maxTokens ?? undefined,
    temperature,
    ...(aiCoreTools ? { tools: aiCoreTools, toolChoice } : {}),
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
