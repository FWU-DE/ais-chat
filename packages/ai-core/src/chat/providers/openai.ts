import { instrumentOpenAiClient } from '@sentry/server-utils';
import OpenAI from 'openai';

import { AiGenerationError, ProviderConfigurationError } from '../../errors';
import type {
  AgenticStreamFn,
  AiModel,
  TextGenerationFn,
  TextStreamFn,
  TokenUsage,
} from '../types';
import { toOpenAIMessages } from '../utils';
import { streamOpenAICompatibleAgenticResponse } from './openai-compatible';

function createOpenAIClient(model: AiModel): OpenAI {
  if (model.setting.provider !== 'openai') {
    throw new ProviderConfigurationError('Invalid model configuration for OpenAI');
  }

  return instrumentOpenAiClient(
    new OpenAI({
      apiKey: model.setting.apiKey,
      baseURL: model.setting.baseUrl,
    }),
  );
}

export function constructOpenAITextStreamFn(model: AiModel): TextStreamFn {
  const client = createOpenAIClient(model);

  return async function* getOpenAITextStream(
    { messages, model: modelName, maxTokens, temperature, abortSignal },
    onComplete,
  ) {
    const stream = await client.chat.completions.create(
      {
        model: modelName,
        messages: toOpenAIMessages(messages),
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: maxTokens,
        temperature,
      },
      { signal: abortSignal },
    );

    let usage: TokenUsage | undefined;

    for await (const chunk of stream) {
      const chunkContent = chunk.choices[0]?.delta?.content;

      if (chunkContent) {
        yield chunkContent;
      }

      if (chunk.usage) {
        usage = {
          completionTokens: chunk.usage.completion_tokens,
          promptTokens: chunk.usage.prompt_tokens,
          totalTokens: chunk.usage.total_tokens,
        };
      }
    }

    if (!usage) {
      throw new AiGenerationError('No usage data returned from OpenAI stream');
    }

    if (onComplete) {
      await onComplete(usage);
    }
  };
}

export function constructOpenAITextGenerationFn(model: AiModel): TextGenerationFn {
  const client = createOpenAIClient(model);

  return async function getOpenAITextGeneration({
    messages,
    model: modelName,
    maxTokens,
    temperature,
    abortSignal,
  }) {
    const response = await client.chat.completions.create(
      {
        model: modelName,
        messages: toOpenAIMessages(messages),
        stream: false,
        max_tokens: maxTokens,
        temperature,
      },
      { signal: abortSignal },
    );

    const text = response.choices[0]?.message?.content ?? '';
    const usage = response.usage;

    if (!usage) {
      throw new AiGenerationError('No usage data returned from OpenAI');
    }

    return {
      text,
      usage: {
        completionTokens: usage.completion_tokens,
        promptTokens: usage.prompt_tokens,
        totalTokens: usage.total_tokens,
      },
    };
  };
}

export function constructOpenAIAgenticStreamFn(model: AiModel): AgenticStreamFn {
  const client = createOpenAIClient(model);

  return async function* getOpenAIAgenticTextStream({
    messages,
    model: modelName,
    maxTokens,
    temperature,
    topP,
    tools,
    toolChoice,
    parallelToolCalls,
    responseFormat,
    abortSignal,
  }) {
    yield* streamOpenAICompatibleAgenticResponse({
      client,
      messages,
      modelName,
      maxTokens,
      // Reasoning models reject sampling parameters, so they are only sent to other models.
      ...(model.reasoning ? {} : { temperature, topP }),
      tools,
      toolChoice,
      parallelToolCalls,
      responseFormat,
      abortSignal,
      providerName: 'OpenAI',
    });
  };
}
