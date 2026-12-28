import { randomUUID } from 'node:crypto';

import type {
  FunctionDeclaration,
  GenerateContentParameters,
  GenerateContentResponse,
  GenerateContentResponsePromptFeedback,
  GenerateContentResponseUsageMetadata,
  Part,
  ThinkingConfig,
  Tool,
  ToolConfig,
} from '@google/genai';
import {
  createPartFromBase64,
  createPartFromText,
  createPartFromUri,
  FinishReason,
  FunctionCallingConfigMode,
} from '@google/genai';

import { AiGenerationError, ResponsibleAIError } from '../../errors';
import { createGoogleClient, formatGoogleError } from '../../google-client';
import type {
  AgenticStreamFn,
  AiModel,
  Message,
  TextGenerationFn,
  TextStreamFn,
  TokenUsage,
  ToolCall,
  ToolChoice,
  ToolDefinition,
} from '../types';
import { estimateTokenUsage, isAbortError } from '../utils';
import {
  constructGoogleAnthropicAgenticStreamFn,
  constructGoogleAnthropicTextGenerationFn,
  constructGoogleAnthropicTextStreamFn,
} from './google-anthropic';

const RESPONSIBLE_AI_FINISH_REASONS = new Set<FinishReason>([
  FinishReason.SAFETY,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
  FinishReason.IMAGE_SAFETY,
  FinishReason.IMAGE_PROHIBITED_CONTENT,
]);

function buildGoogleParts(message: Message): Part[] {
  const parts: Part[] = [];

  if (message.content !== '') {
    parts.push(createPartFromText(message.content));
  }

  for (const attachment of message.attachments ?? []) {
    if (attachment.type !== 'image') {
      continue;
    }

    parts.push(createGoogleImagePart(attachment.url, attachment.contentType));
  }

  if (parts.length === 0) {
    parts.push(createPartFromText(''));
  }

  return parts;
}

function createGoogleImagePart(url: string, contentType: string): Part {
  const base64DataUrl = /^data:image\/[a-z0-9.+-]+;base64,(.+)$/i.exec(url);
  const base64Data = base64DataUrl?.[1];
  return base64Data !== undefined
    ? createPartFromBase64(base64Data, contentType)
    : createPartFromUri(url, contentType);
}

function buildGoogleGenerateContentParameters({
  messages,
  model,
  maxTokens,
  temperature,
  tools,
  toolChoice,
  abortSignal,
  thinkingConfig,
}: Parameters<TextGenerationFn>[0] & {
  thinkingConfig?: ThinkingConfig;
}): GenerateContentParameters {
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: buildGoogleParts(message),
    }));
  const systemInstruction = messages
    .filter((message) => message.role === 'system' && message.content !== '')
    .map((message) => createPartFromText(message.content));
  const config = {
    ...(systemInstruction.length > 0 ? { systemInstruction } : {}),
    ...(maxTokens !== undefined ? { maxOutputTokens: maxTokens } : {}),
    ...(temperature !== undefined ? { temperature } : {}),
    ...(abortSignal !== undefined ? { abortSignal } : {}),
    ...(thinkingConfig !== undefined ? { thinkingConfig } : {}),
    ...buildGoogleToolConfig(tools, toolChoice),
  };

  return {
    model,
    contents: contents.length > 0 ? contents : [{ role: 'user', parts: [createPartFromText('')] }],
    ...(Object.keys(config).length > 0 ? { config } : {}),
  };
}

// Gemini returns thought summary text as parts flagged `thought: true`, mixed in with normal content parts.
function extractGoogleThoughtText(chunk: GenerateContentResponse): string {
  const parts = chunk.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((part) => part.thought === true && part.text !== undefined)
    .map((part) => part.text)
    .join('');
}

function getGoogleThinkingConfig(model: AiModel): ThinkingConfig | undefined {
  const additionalParameters = model.additionalParameters as
    { thinkingConfig?: ThinkingConfig } | undefined;
  return additionalParameters?.thinkingConfig;
}

function toGoogleFunctionDeclarations(
  tools: ToolDefinition[] | undefined,
): FunctionDeclaration[] | undefined {
  if (!tools) {
    return undefined;
  }

  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    // Legacy provider: our strict-mode schema is a valid subset, but the SDK's Schema type is wider.
    parameters: tool.parameters as unknown as FunctionDeclaration['parameters'],
  }));
}

function buildGoogleToolConfig(
  tools: ToolDefinition[] | undefined,
  toolChoice: ToolChoice | undefined,
): { tools?: Tool[]; toolConfig?: ToolConfig } {
  const functionDeclarations = toGoogleFunctionDeclarations(tools);
  const googleTools = functionDeclarations ? [{ functionDeclarations }] : undefined;

  if (!toolChoice && !googleTools) {
    return {};
  }

  if (typeof toolChoice === 'object') {
    return {
      ...(googleTools ? { tools: googleTools } : {}),
      toolConfig: {
        functionCallingConfig: {
          mode: FunctionCallingConfigMode.ANY,
          allowedFunctionNames: [toolChoice.name],
        },
      },
    };
  }

  const functionCallingConfig =
    toolChoice === 'none'
      ? { mode: FunctionCallingConfigMode.NONE }
      : toolChoice === 'required'
        ? {
            mode: FunctionCallingConfigMode.ANY,
            ...(functionDeclarations && functionDeclarations.length > 0
              ? {
                  allowedFunctionNames: functionDeclarations
                    .map((tool) => tool.name)
                    .filter(Boolean) as string[],
                }
              : {}),
          }
        : toolChoice === 'auto'
          ? { mode: FunctionCallingConfigMode.AUTO }
          : undefined;

  return {
    ...(googleTools ? { tools: googleTools } : {}),
    ...(functionCallingConfig ? { toolConfig: { functionCallingConfig } } : {}),
  };
}

function getResponsibleAiMessage({
  promptFeedback,
  finishReason,
}: {
  promptFeedback?: GenerateContentResponsePromptFeedback;
  finishReason?: FinishReason;
}): string | undefined {
  if (promptFeedback?.blockReasonMessage) {
    return promptFeedback.blockReasonMessage;
  }

  if (promptFeedback?.blockReason) {
    return `Google Vertex AI blocked the prompt: ${promptFeedback.blockReason}`;
  }

  if (finishReason && RESPONSIBLE_AI_FINISH_REASONS.has(finishReason)) {
    return `Google Vertex AI blocked the response: ${finishReason}`;
  }

  return undefined;
}

function assertGoogleResponseAllowed(response: GenerateContentResponse): void {
  const finishReason = response.candidates?.[0]?.finishReason;
  const errorMessage = getResponsibleAiMessage({
    promptFeedback: response.promptFeedback,
    finishReason,
  });

  if (errorMessage) {
    throw new ResponsibleAIError(errorMessage);
  }
}

function toTokenUsage({
  usageMetadata,
  messages,
  text,
}: {
  usageMetadata?: GenerateContentResponseUsageMetadata;
  messages: Message[];
  text: string;
}): TokenUsage {
  if (
    usageMetadata?.promptTokenCount !== undefined ||
    usageMetadata?.candidatesTokenCount !== undefined ||
    usageMetadata?.totalTokenCount !== undefined
  ) {
    const promptTokens = usageMetadata.promptTokenCount ?? 0;
    const completionTokens = usageMetadata.candidatesTokenCount ?? 0;

    return {
      promptTokens,
      completionTokens,
      totalTokens:
        usageMetadata.totalTokenCount ??
        promptTokens +
          completionTokens +
          (usageMetadata.toolUsePromptTokenCount ?? 0) +
          (usageMetadata.thoughtsTokenCount ?? 0),
    };
  }

  return estimateTokenUsage({ messages, text });
}

export function constructGoogleTextStreamFn(model: AiModel): TextStreamFn {
  if (model.name.startsWith('anthropic/')) {
    return constructGoogleAnthropicTextStreamFn(model);
  }
  const clientConfig = createGoogleClient(model);

  return async function* getGoogleTextStream(
    { messages, model: modelName, maxTokens, temperature, abortSignal },
    onComplete,
  ) {
    try {
      const stream = await clientConfig.client.models.generateContentStream(
        buildGoogleGenerateContentParameters({
          messages,
          model: modelName,
          maxTokens,
          temperature,
          abortSignal,
        }),
      );

      let text = '';
      let usage: TokenUsage | undefined;

      for await (const chunk of stream) {
        assertGoogleResponseAllowed(chunk);

        const chunkText = chunk.text ?? '';
        if (chunkText !== '') {
          text += chunkText;
          yield chunkText;
        }

        if (chunk.usageMetadata) {
          usage = toTokenUsage({
            usageMetadata: chunk.usageMetadata,
            messages,
            text,
          });
        }
      }

      const resolvedUsage = usage ?? toTokenUsage({ messages, text });

      if (onComplete) {
        await onComplete(resolvedUsage);
      }
    } catch (error) {
      if (error instanceof ResponsibleAIError || error instanceof AiGenerationError) {
        throw error;
      }

      throw new AiGenerationError(formatGoogleError('Google Vertex AI Chat', error));
    }
  };
}

export function constructGoogleTextGenerationFn(model: AiModel): TextGenerationFn {
  if (model.name.startsWith('anthropic/')) {
    return constructGoogleAnthropicTextGenerationFn(model);
  }
  const clientConfig = createGoogleClient(model);

  return async function getGoogleTextGeneration({
    messages,
    model: modelName,
    maxTokens,
    temperature,
    abortSignal,
  }) {
    try {
      const response = await clientConfig.client.models.generateContent(
        buildGoogleGenerateContentParameters({
          messages,
          model: modelName,
          maxTokens,
          temperature,
          abortSignal,
        }),
      );

      assertGoogleResponseAllowed(response);

      const text = response.text ?? '';

      return {
        text,
        usage: toTokenUsage({
          usageMetadata: response.usageMetadata,
          messages,
          text,
        }),
      };
    } catch (error) {
      if (error instanceof ResponsibleAIError || error instanceof AiGenerationError) {
        throw error;
      }

      throw new AiGenerationError(formatGoogleError('Google Vertex AI Chat', error));
    }
  };
}

export function constructGoogleAgenticStreamFn(model: AiModel): AgenticStreamFn {
  if (model.name.startsWith('anthropic/')) {
    return constructGoogleAnthropicAgenticStreamFn(model);
  }
  const clientConfig = createGoogleClient(model);

  return async function* getGoogleAgenticStream({
    messages,
    model: modelName,
    maxTokens,
    temperature,
    tools,
    toolChoice,
    abortSignal,
  }) {
    let text = '';
    // Gemini reports cumulative usage on every chunk, so the last one survives an abort.
    let usage: TokenUsage | undefined;

    try {
      const stream = await clientConfig.client.models.generateContentStream(
        buildGoogleGenerateContentParameters({
          messages,
          model: modelName,
          maxTokens,
          temperature,
          tools,
          toolChoice,
          abortSignal,
          thinkingConfig: getGoogleThinkingConfig(model),
        }),
      );

      let functionCalls: NonNullable<GenerateContentResponse['functionCalls']> | undefined;

      for await (const chunk of stream) {
        assertGoogleResponseAllowed(chunk);

        const thoughtText = extractGoogleThoughtText(chunk);
        if (thoughtText !== '') {
          yield { type: 'reasoning_summary', delta: thoughtText };
        }

        const chunkText = chunk.text ?? '';
        if (chunkText !== '') {
          text += chunkText;
          yield { type: 'text', delta: chunkText };
        }

        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          functionCalls = chunk.functionCalls;
        }

        if (chunk.usageMetadata) {
          usage = toTokenUsage({
            usageMetadata: chunk.usageMetadata,
            messages,
            text,
          });
        }
      }

      if (functionCalls) {
        for (const functionCall of functionCalls) {
          if (!functionCall.name) {
            throw new AiGenerationError(
              'Incomplete tool call returned from Google Vertex AI stream',
            );
          }

          const id = functionCall.id ?? randomUUID();

          yield {
            type: 'tool_call',
            call: {
              id,
              name: functionCall.name,
              arguments: JSON.stringify(functionCall.args ?? {}),
            } satisfies ToolCall,
          };
        }
      }

      const resolvedUsage = usage ?? toTokenUsage({ messages, text });
      yield { type: 'finish', usage: resolvedUsage };
    } catch (error) {
      if (error instanceof ResponsibleAIError || error instanceof AiGenerationError) {
        throw error;
      }

      if (isAbortError(error, abortSignal)) {
        // Partial tool calls are unusable, but the prompt was consumed upstream and still costs money.
        yield { type: 'finish', usage: usage ?? estimateTokenUsage({ messages, text }) };
        return;
      }

      throw new AiGenerationError(formatGoogleError('Google Vertex AI Agentic stream', error));
    }
  };
}
