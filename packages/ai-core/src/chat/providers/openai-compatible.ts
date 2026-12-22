import type OpenAI from 'openai';

import { AiGenerationError } from '../../errors';
import type {
  FinishReason,
  Message,
  ResponseFormat,
  StreamEvent,
  TokenUsage,
  ToolCall,
  ToolChoice,
  ToolDefinition,
} from '../types';
import { estimateTokenUsage, isAbortError, toOpenAIResponsesInput, toOpenAITools } from '../utils';
import { parseCacheUsage } from './bifrost-usage';

type OpenAICompatibleAgenticStreamArgs = {
  client: OpenAI;
  messages: Message[];
  modelName: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  tools?: ToolDefinition[];
  toolChoice?: ToolChoice;
  parallelToolCalls?: boolean;
  responseFormat?: ResponseFormat;
  abortSignal?: AbortSignal;
  getUsage?: (result: { content: string; toolCalls: ToolCall[] }) => TokenUsage;
  providerName: string;
  createOptions?: Parameters<OpenAI['responses']['create']>[1];
  additionalParameters?: Record<string, unknown>;
  getUsageInfo?: (headers: Headers) => UsageInfo | Promise<UsageInfo>;
};

type UsageInfo = {
  modelId?: string;
  /** The real upstream provider that served the request, when the provider reports it. */
  provider?: string;
  /** The real upstream model name that served the request, when the provider reports it. */
  modelName?: string;
};

type ToolCallAccumulator = {
  id: string;
  callId: string;
  name: string;
  arguments: string;
};

function createToolCallAccumulator(): ToolCallAccumulator {
  return { id: '', callId: '', name: '', arguments: '' };
}

function applyFunctionCallItem(
  toolCall: ToolCallAccumulator,
  item: OpenAI.Responses.ResponseFunctionToolCall,
) {
  toolCall.id = item.id ?? item.call_id;
  toolCall.callId = item.call_id;
  toolCall.name = item.name;
  toolCall.arguments = item.arguments;
}

export async function* streamOpenAICompatibleAgenticResponse({
  client,
  messages,
  modelName,
  maxTokens,
  temperature,
  topP,
  tools,
  toolChoice,
  parallelToolCalls,
  responseFormat,
  abortSignal,
  getUsage,
  providerName,
  createOptions,
  additionalParameters,
  getUsageInfo,
}: OpenAICompatibleAgenticStreamArgs): AsyncGenerator<StreamEvent> {
  const { data: stream, response: httpResponse } = await client.responses
    .create(
      {
        model: modelName,
        input: toOpenAIResponsesInput(messages),
        stream: true,
        max_output_tokens: maxTokens,
        ...(temperature !== undefined ? { temperature } : {}),
        ...(topP !== undefined ? { top_p: topP } : {}),
        tools: toOpenAITools(tools),
        tool_choice: toolChoice,
        ...(parallelToolCalls !== undefined ? { parallel_tool_calls: parallelToolCalls } : {}),
        ...additionalParameters,
        ...(responseFormat
          ? { text: { ...getTextParameters(additionalParameters), format: responseFormat } }
          : {}),
      },
      { ...createOptions, ...(abortSignal ? { signal: abortSignal } : {}) },
    )
    .withResponse();
  const usageInfo = (await getUsageInfo?.(httpResponse.headers)) ?? {};

  let content = '';
  let usage: TokenUsage | undefined;
  let finishReason: FinishReason | undefined;
  const toolCalls = new Map<number, ToolCallAccumulator>();

  try {
    for await (const chunk of stream) {
      if (chunk.type === 'response.output_text.delta') {
        content += chunk.delta;
        yield { type: 'text', delta: chunk.delta };
      } else if (chunk.type === 'response.reasoning_summary_text.delta') {
        yield {
          type: 'reasoning_summary',
          delta: chunk.delta,
          part: { itemId: chunk.item_id, summaryIndex: chunk.summary_index },
        };
      } else if (chunk.type === 'response.function_call_arguments.delta') {
        const existingToolCall = toolCalls.get(chunk.output_index) ?? createToolCallAccumulator();

        existingToolCall.arguments += chunk.delta;
        toolCalls.set(chunk.output_index, existingToolCall);
      } else if (chunk.type === 'response.function_call_arguments.done') {
        const existingToolCall = toolCalls.get(chunk.output_index) ?? createToolCallAccumulator();

        existingToolCall.arguments = chunk.arguments;
        toolCalls.set(chunk.output_index, existingToolCall);
      } else if (
        chunk.type === 'response.output_item.added' &&
        chunk.item.type === 'function_call'
      ) {
        // Calls without arguments (e.g. Llama) may never emit argument or done events.
        const existingToolCall = toolCalls.get(chunk.output_index) ?? createToolCallAccumulator();
        const streamedArguments = existingToolCall.arguments;

        applyFunctionCallItem(existingToolCall, chunk.item);
        existingToolCall.arguments = streamedArguments || chunk.item.arguments;
        toolCalls.set(chunk.output_index, existingToolCall);
      } else if (
        chunk.type === 'response.output_item.done' &&
        chunk.item.type === 'function_call'
      ) {
        const existingToolCall = toolCalls.get(chunk.output_index) ?? createToolCallAccumulator();

        applyFunctionCallItem(existingToolCall, chunk.item);
        toolCalls.set(chunk.output_index, existingToolCall);
      }

      if (chunk.type === 'response.incomplete') {
        finishReason = toFinishReason(chunk.response.incomplete_details?.reason);
      }

      if (
        (chunk.type === 'response.completed' ||
          chunk.type === 'response.incomplete' ||
          chunk.type === 'response.failed') &&
        chunk.response.usage
      ) {
        usage = {
          completionTokens: chunk.response.usage.output_tokens,
          promptTokens: chunk.response.usage.input_tokens,
          totalTokens: chunk.response.usage.total_tokens,
          ...parseCacheUsage(chunk.response.usage),
        };
      }
    }
  } catch (error) {
    if (!isAbortError(error, abortSignal)) {
      throw error;
    }
  }

  // The OpenAI SDK ends an aborted stream without throwing, so the signal has to be checked too.
  if (abortSignal?.aborted) {
    // Partial tool calls are unusable, but the prompt was consumed upstream and still costs money.
    yield {
      type: 'finish',
      usage: usage ?? estimateTokenUsage({ messages, text: content }),
      ...(usageInfo.modelId ? { modelId: usageInfo.modelId } : {}),
      ...(usageInfo.provider ? { provider: usageInfo.provider } : {}),
      ...(usageInfo.modelName ? { modelName: usageInfo.modelName } : {}),
    };
    return;
  }

  const resolvedToolCalls: ToolCall[] = [];
  for (const [, toolCall] of [...toolCalls.entries()].sort(([left], [right]) => left - right)) {
    if ((!toolCall.callId && !toolCall.id) || !toolCall.name) {
      throw new AiGenerationError(`Incomplete tool call returned from ${providerName} stream`);
    }

    resolvedToolCalls.push({
      id: toolCall.callId || toolCall.id,
      name: toolCall.name,
      arguments: toolCall.arguments,
    });
  }

  if (!usage) {
    usage = getUsage?.({ content, toolCalls: resolvedToolCalls });
  }

  if (!usage) {
    throw new AiGenerationError(`No usage data returned from ${providerName} stream`);
  }

  for (const toolCall of resolvedToolCalls) {
    yield {
      type: 'tool_call',
      call: toolCall,
    };
  }

  yield {
    type: 'finish',
    usage,
    ...(usageInfo.modelId ? { modelId: usageInfo.modelId } : {}),
    ...(usageInfo.provider ? { provider: usageInfo.provider } : {}),
    ...(usageInfo.modelName ? { modelName: usageInfo.modelName } : {}),
    ...(finishReason ? { finishReason } : {}),
  };
}

/** Keeps other `text` settings of the model (e.g. `verbosity`) when a response format is added. */
function getTextParameters(additionalParameters: Record<string, unknown> | undefined) {
  const text = additionalParameters?.text;
  return text && typeof text === 'object' ? text : {};
}

function toFinishReason(
  reason: OpenAI.Responses.Response.IncompleteDetails['reason'] | undefined,
): FinishReason | undefined {
  if (reason === 'max_output_tokens') return 'length';
  if (reason === 'content_filter') return 'content_filter';
  return undefined;
}
