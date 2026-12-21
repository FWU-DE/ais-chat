import type { LlmModelWithSecrets } from '@ais-chat/api-database';
import { z } from 'zod';

import type { ToolParameters } from './tool-parameters';

export const CONVERSATION_ROLES = ['system', 'user', 'assistant', 'tool'] as const;
export type ConversationRole = (typeof CONVERSATION_ROLES)[number];

/**
 * Attachment type in messages.
 * We only support images for now.
 */
export type ChatAttachment = ChatImageAttachment;

/**
 * An image attachment in a chat message.
 * Url is a public link to the image or a base64-encoded data URL.
 */
export type ChatImageAttachment = {
  contentType: string;
  url: string;
  type: 'image';
};

export function isChatImageAttachment(
  attachment: ChatAttachment,
): attachment is ChatImageAttachment {
  return attachment.type === 'image';
}

/**
 * A tool call requested by the assistant.
 */
export type ToolCall = {
  id: string;
  name: string;
  arguments: string;
};

/**
 * Defines a tool that can be invoked by the model.
 *
 * Built-in tools use a strict-mode-safe schema from `toolParameters()` and are always sent with
 * strict mode. Tools defined by external clients (e.g. the public API) carry an arbitrary JSON
 * schema and must opt in to strict mode explicitly, as in the OpenAI API.
 */
export type ToolDefinition = {
  name: string;
  description: string;
} & (
  | { parameters: ToolParameters; strict?: undefined }
  | { parameters: Record<string, unknown>; strict: boolean }
);

/** Standard shape for a failed tool call, used both by tool handlers and the agent loop's catch-all. */
export const toolErrorResultSchema = z.object({
  error: z.string(),
});

export type ToolErrorResult = z.infer<typeof toolErrorResultSchema>;

export type ToolHandlerOptions = {
  abortSignal?: AbortSignal;
  /** Reports the cost of an LLM call a tool makes internally, so it is billed to the user like any other model usage. */
  reportUsage?: (usage: ModelUsage) => void;
};

/**
 * A successful tool result. The `error` prop is the discriminator between success and error
 * results, so a success result must never carry one.
 */
export type ToolResult = object & {
  error?: never;
};

export type ToolOutcome<
  TResult extends ToolResult = ToolResult,
  TError extends object = object,
> = Promise<TResult | (ToolErrorResult & TError)>;

export type ToolHandler<TResult extends ToolResult = ToolResult, TError extends object = object> = (
  args: Record<string, unknown>,
  options?: ToolHandlerOptions,
) => ToolOutcome<TResult, TError>;

export type ToolRegistryEntry<TResult extends ToolResult = ToolResult> = {
  definition: ToolDefinition;
  /** Only the first call in an agent run may execute, even when its arguments are invalid. */
  oncePerRun?: boolean;
  handler: ToolHandler<TResult>;
};

export type ToolRegistry = Record<string, ToolRegistryEntry>;

export type Message = {
  role: ConversationRole;
  content: string;
  attachments?: ChatAttachment[];
  toolCalls?: ToolCall[];
  toolCallId?: string;
};

/** Lets the model decide (`auto`), forbids (`none`) or forces tool calls, optionally of one named tool. */
export type ToolChoice = 'auto' | 'none' | 'required' | { type: 'function'; name: string };

/** Output format of the model's text, e.g. JSON matching a schema (structured outputs). */
export type ResponseFormat =
  | { type: 'text' }
  | { type: 'json_object' }
  | {
      type: 'json_schema';
      name: string;
      description?: string;
      schema: Record<string, unknown>;
      strict?: boolean;
    };

/** Why the model stopped generating, if it did not simply finish its answer. */
export type FinishReason = 'stop' | 'length' | 'content_filter';

export type GenerationOptions = {
  maxTokens?: number;
  temperature?: number;
  tools?: ToolDefinition[];
  toolChoice?: ToolChoice;
  /** Aborts the upstream provider request so a stalled stream cannot be retained indefinitely. */
  abortSignal?: AbortSignal;
  /** Resolved server-side models used only by the Bifrost provider. */
  fallbackModels?: AiModel[];
  /** Only supported by providers using the OpenAI Responses API. */
  topP?: number;
  /** Only supported by providers using the OpenAI Responses API. */
  parallelToolCalls?: boolean;
  /** Only supported by providers using the OpenAI Responses API. */
  responseFormat?: ResponseFormat;
};

export type TextGenerationArgs = {
  messages: Message[];
  model: string;
  /** Resolved server-side models used only by the Bifrost provider. */
  fallbackModels?: AiModel[];
} & GenerationOptions;

export type TokenUsage = {
  completionTokens: number;
  promptTokens: number;
  totalTokens: number;
  /** Subset of `promptTokens` served from the prompt cache. */
  cachedPromptTokens?: number;
  /** Subset of `promptTokens` written to the prompt cache. */
  cacheWriteTokens?: number;
  /** Set when the provider never reported usage and the numbers were derived locally. */
  estimated?: boolean;
};

export type ModelSelection = {
  modelIds: readonly [string, ...string[]];
  modelName: string;
  onModelUsed?: (modelId: string) => void | Promise<void>;
};

/** Usage billed to a single model during an agentic turn, including the real upstream provider/model that served it. */
export type ModelUsage = {
  modelId: string;
  usage: TokenUsage;
  priceInCents: number;
  provider: string;
  modelName: string;
};

export type TextResponse = {
  text: string;
  usage: TokenUsage;
  modelId?: string;
  /** The real upstream provider that served the request (e.g. as reported by Bifrost). */
  provider?: string;
  /** The real upstream model name that served the request (e.g. as reported by Bifrost). */
  modelName?: string;
  /**
   * `true` if the model stopped before finishing, e.g. at its output token limit, so `text` can be
   * cut off. Only set by providers that report it (currently Bifrost); `undefined` means unknown.
   */
  isIncomplete?: boolean;
};

/**
 * Events yielded by the agentic stream.
 */
export type StreamEvent =
  | { type: 'text'; delta: string }
  | { type: 'reasoning_summary'; delta: string; part?: { itemId: string; summaryIndex: number } }
  | { type: 'tool_call'; call: ToolCall }
  | {
      type: 'finish';
      usage: TokenUsage;
      modelId?: string;
      /** The real upstream provider that served the request (e.g. as reported by Bifrost). */
      provider?: string;
      /** The real upstream model name that served the request (e.g. as reported by Bifrost). */
      modelName?: string;
      /** Only reported by providers using the OpenAI Responses API. */
      finishReason?: FinishReason;
    };

export type TextGenerationFn = (args: TextGenerationArgs) => Promise<TextResponse>;

export type TextStreamFn = (
  args: TextGenerationArgs,
  onComplete?: (usage: TokenUsage, modelId?: string) => void | Promise<void>,
) => AsyncGenerator<string>;

export type AgenticStreamFn = (args: TextGenerationArgs) => AsyncGenerator<StreamEvent>;

// TODO: Just an alias for now, since the llmModel table needs renaming (it has image and embedding models too)
export type AiModel = LlmModelWithSecrets;
