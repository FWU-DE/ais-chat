import type { ResponseFormat, ToolCall, ToolChoice, ToolDefinition } from '@ais-chat/ai-core';
import type OpenAI from 'openai';
import type {
  ChatCompletionFunctionTool,
  ChatCompletionNamedToolChoice,
} from 'openai/resources/chat/completions.js';
import type {
  ResponseFormatJSONObject,
  ResponseFormatJSONSchema,
  ResponseFormatText,
} from 'openai/resources/shared.js';

/**
 * Converts client-defined OpenAI function tools to ai-core tool definitions.
 * As in the OpenAI API, strict mode is opt-in, so any JSON schema can be passed through.
 */
export function convertToAiCoreTools(
  tools: ChatCompletionFunctionTool[] | undefined,
): ToolDefinition[] | undefined {
  if (!tools?.length) return undefined;

  return tools.map(({ function: fn }) => ({
    name: fn.name,
    description: fn.description ?? '',
    // Strict-mode compatible, so zero-argument tools also work with `strict: true`
    parameters: fn.parameters ?? {
      type: 'object',
      properties: {},
      required: [],
      additionalProperties: false,
    },
    strict: fn.strict ?? false,
  }));
}

export function toOpenAIToolCall(
  toolCall: ToolCall,
): OpenAI.Chat.Completions.ChatCompletionMessageFunctionToolCall {
  return {
    id: toolCall.id,
    type: 'function',
    function: { name: toolCall.name, arguments: toolCall.arguments },
  };
}

export function convertToAiCoreToolChoice(
  toolChoice: 'auto' | 'none' | 'required' | ChatCompletionNamedToolChoice | undefined,
): ToolChoice | undefined {
  return typeof toolChoice === 'object'
    ? { type: 'function', name: toolChoice.function.name }
    : toolChoice;
}

export function convertToAiCoreResponseFormat(
  responseFormat:
    ResponseFormatText | ResponseFormatJSONObject | ResponseFormatJSONSchema | undefined,
): ResponseFormat | undefined {
  if (responseFormat?.type !== 'json_schema') return responseFormat;

  const { name, description, schema, strict } = responseFormat.json_schema;
  return {
    type: 'json_schema',
    name,
    ...(description ? { description } : {}),
    schema: schema ?? {},
    ...(typeof strict === 'boolean' ? { strict } : {}),
  };
}
