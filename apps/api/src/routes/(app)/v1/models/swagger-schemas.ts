import { llmModelPriceMetadataVariants } from '@ais-chat/shared-core/schemas/llm-model-price-metadata';
import { FastifySchema } from 'fastify/types/schema';
import { z } from 'zod';

import { SWAGGER_DEFAULT_RESPONSES_SCHEMA } from '@/swagger/const';

// Derived from the current Zod variants, so the docs list every price field per model type.
const llmModelPriceMetadataJsonSchema = z.toJSONSchema(z.union(llmModelPriceMetadataVariants), {
  io: 'output',
  target: 'openapi-3.0',
  unrepresentable: 'any',
});

type ModelArraySchema = {
  type: 'array';
  description: string;
  items: { type: 'object'; properties: Record<string, unknown> };
};

/** Documents both the default array and the OpenAI model list returned for `X-API-Format: openai`. */
function withOpenAIModelList({ type, description, items }: ModelArraySchema) {
  return {
    description,
    oneOf: [
      { type, items },
      {
        type: 'object',
        description: 'OpenAI model list, returned with the header `X-API-Format: openai`',
        properties: {
          object: { type: 'string', enum: ['list'] },
          data: {
            type: 'array',
            items: {
              ...items,
              properties: {
                ...items.properties,
                id: { type: 'string', description: 'The model name, as used in requests' },
                object: { type: 'string', enum: ['model'] },
                created: { type: 'number', description: 'Unix timestamp in seconds' },
                owned_by: { type: 'string' },
              },
            },
          },
        },
        required: ['object', 'data'],
      },
    ],
  };
}

export const modelRequestSwaggerSchema: FastifySchema = {
  response: {
    200: withOpenAIModelList({
      type: 'array',
      description:
        'An array of models by default, or an OpenAI model list with the header `X-API-Format: openai`.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
          provider: { type: 'string' },
          displayName: { type: 'string' },
          description: { type: 'string' },
          supportedImageFormats: { type: 'array', items: { type: 'string' } },
          priceMetadata: {
            ...llmModelPriceMetadataJsonSchema,
            description: 'Pricing metadata; the shape depends on the model type.',
          },
          modelConfig: {
            type: ['object', 'null'],
            description:
              'Speech model configuration. Speech models expose their available voices here.',
            properties: {
              voices: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { name: { type: 'string' }, displayName: { type: 'string' } },
                },
              },
            },
          },
        },
      },
    }),
    ...SWAGGER_DEFAULT_RESPONSES_SCHEMA,
  },
  headers: {
    type: 'object',
    properties: {
      'x-api-format': {
        type: 'string',
        enum: ['openai'],
        description: 'Returns the OpenAI model list format',
      },
    },
  },
  summary: 'List models for the current api key and project',
  description:
    'Lists text, image, embedding, safety, and speech models. Speech model voices are available in modelConfig.voices; supportedImageFormats lists image capabilities.',
  security: [{ bearerAuth: [] }],
};
