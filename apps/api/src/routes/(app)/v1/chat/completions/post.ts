import { dbGetModelsByApiKeyId } from '@ais-chat/api-database';
import { FastifyReply, FastifyRequest } from 'fastify';
import { ChatCompletionMessageParam } from 'openai/resources/chat/completions.js';
import { z } from 'zod';

import { chatCompletion, chatCompletionStream } from '@/ai-core-adapter/chat';
import { handleAiCoreError } from '@/ai-core-adapter/errors';
import { createClientDisconnectSignal, validateApiKeyWithResult } from '@/routes/utils';

// Define content part schemas for image and text
const textContentPartSchema = z.object({
  type: z.literal('text'),
  text: z.string(),
});

const imageUrlContentPartSchema = z.object({
  type: z.literal('image_url'),
  image_url: z.object({
    url: z.string(),
    detail: z.enum(['auto', 'low', 'high']).optional(),
  }),
});

const contentPartSchema = z.union([textContentPartSchema, imageUrlContentPartSchema]);

// Content can be either a string (legacy format) or an array of content parts (new format with image support)
const messageContentSchema = z.union([z.string(), z.array(contentPartSchema)]);

const toolCallSchema = z.object({
  id: z.string(),
  type: z.literal('function'),
  function: z.object({
    name: z.string(),
    arguments: z.string(),
  }),
});

const messageSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.enum(['system', 'user', 'developer']),
    content: messageContentSchema,
  }),
  z.object({
    role: z.literal('assistant'),
    // OpenAI clients send `null` content for assistant messages that only contain tool calls
    content: messageContentSchema.nullish(),
    tool_calls: z.array(toolCallSchema).optional(),
  }),
  z.object({
    role: z.literal('tool'),
    content: z.union([z.string(), z.array(textContentPartSchema)]),
    tool_call_id: z.string(),
  }),
]);

const toolSchema = z.object({
  type: z.literal('function'),
  function: z.object({
    name: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
    description: z.string().optional(),
    parameters: z.record(z.string(), z.unknown()).optional(),
    strict: z.boolean().optional().nullable(),
  }),
});

const toolChoiceSchema = z.union([
  z.enum(['auto', 'none', 'required']),
  z.object({
    type: z.literal('function'),
    function: z.object({ name: z.string() }),
  }),
]);

const responseFormatSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text') }),
  z.object({ type: z.literal('json_object') }),
  z.object({
    type: z.literal('json_schema'),
    json_schema: z.object({
      name: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
      description: z.string().optional(),
      schema: z.record(z.string(), z.unknown()),
      strict: z.boolean().optional().nullable(),
    }),
  }),
]);

const completionRequestSchema = z
  .object({
    model: z.string(),
    messages: z.array(messageSchema),
    max_tokens: z.number().optional().nullable(),
    max_completion_tokens: z.number().optional().nullable(),
    temperature: z.coerce.number().optional(),
    top_p: z.number().optional().nullable(),
    stream: z.boolean().optional(),
    stream_options: z.object({ include_usage: z.boolean().optional() }).optional().nullable(),
    tools: z.array(toolSchema).optional(),
    tool_choice: toolChoiceSchema.optional(),
    parallel_tool_calls: z.boolean().optional(),
    response_format: responseFormatSchema.optional(),
    // Accepted for compatibility with OpenAI clients, but not supported by the Responses API
    stop: z
      .union([z.string(), z.array(z.string())])
      .optional()
      .nullable(),
    seed: z.number().int().optional().nullable(),
  })
  .superRefine(({ tools, tool_choice }, ctx) => {
    // As in the OpenAI API: a forced tool choice must not be dropped silently without tools
    if (tool_choice === 'required' && !tools?.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['tool_choice'],
        message: "tool_choice 'required' needs at least one tool in tools",
      });
    }
    if (
      typeof tool_choice === 'object' &&
      !tools?.some(({ function: fn }) => fn.name === tool_choice.function.name)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['tool_choice'],
        message: `tool_choice names the function '${tool_choice.function.name}', which is not in tools`,
      });
    }
  });

export type CompletionRequest = z.infer<typeof completionRequestSchema>;

export async function handler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  // Registered before the first await, so a disconnect during validation is not missed
  const abortSignal = createClientDisconnectSignal(reply);
  const [apiKeyError, apiKey] = await validateApiKeyWithResult(request, reply);

  if (apiKeyError !== null) {
    reply.status(401).send({ error: apiKeyError.message });
    return;
  }

  if (apiKey === undefined) return;

  const requestParseResult = completionRequestSchema.safeParse(request.body);
  if (!requestParseResult.success) {
    reply.status(400).send({
      error: 'Bad request',
      details: requestParseResult.error.message,
    });
    return;
  }

  const body = requestParseResult.data;
  const safetyModel = (await dbGetModelsByApiKeyId({ apiKeyId: apiKey.id })).find(
    (model) => model.priceMetadata.type === 'safety',
  );
  // The client is gone, so neither the safety check nor the generation is needed
  if (abortSignal.aborted) {
    reply.hijack();
    return;
  }
  if (body.stream) {
    try {
      const stream = await chatCompletionStream({
        modelName: body.model,
        messages: body.messages as ChatCompletionMessageParam[],
        apiKeyId: apiKey.id,
        maxTokens: body.max_completion_tokens ?? body.max_tokens,
        temperature: body.temperature,
        safetyModelName: safetyModel?.name,
        tools: body.tools,
        toolChoice: body.tool_choice,
        ...getExtendedOptions(body),
        abortSignal,
      });

      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Transfer-Encoding': 'chunked',
        Connection: 'keep-alive',
      });

      const reader = stream.getReader();

      async function processStream() {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          // Keeps draining after a disconnect, so the usage reported after the abort is billed
          if (!reply.raw.destroyed) reply.raw.write(value);
        }
      }

      processStream()
        .catch((error) => {
          reply.log.error(error, 'Error processing stream');
        })
        .finally(() => {
          if (reply.raw.destroyed) return;
          reply.raw.write('data: [DONE]\n\n');
          reply.raw.end();
        });
    } catch (error) {
      // Errors thrown before the stream starts (e.g. model not found, quota exceeded)
      if (!handleAiCoreError(reply, error)) {
        reply.log.error(error, 'Error in streaming completion');
        reply.status(500).send({
          error: 'An error occurred',
          details: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  } else {
    try {
      const response = await chatCompletion({
        modelName: body.model,
        messages: body.messages as ChatCompletionMessageParam[],
        apiKeyId: apiKey.id,
        maxTokens: body.max_completion_tokens ?? body.max_tokens,
        temperature: body.temperature,
        safetyModelName: safetyModel?.name,
        tools: body.tools,
        toolChoice: body.tool_choice,
        ...getExtendedOptions(body),
        abortSignal,
      });

      reply.status(200).send(response);
    } catch (error) {
      if (!handleAiCoreError(reply, error)) {
        reply.log.error(error, 'Error in non-streaming completion');
        reply.status(500).send({
          error: 'An error occurred',
          details: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return;
  }
}

function getExtendedOptions(body: CompletionRequest) {
  return {
    topP: body.top_p ?? undefined,
    parallelToolCalls: body.parallel_tool_calls,
    responseFormat: body.response_format,
    includeUsage: body.stream_options?.include_usage,
  };
}
