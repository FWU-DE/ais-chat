import { currentLlmModelPriceMetadataVariants } from '@ais-chat/shared-core/schemas/llm-model-price-metadata';
import { FastifySchema } from 'fastify/types/schema';
import { z } from 'zod';

import { SWAGGER_DEFAULT_RESPONSES_SCHEMA } from '@/swagger/const';

// Derived from the current Zod variants, so the docs list every price field per model type.
const llmModelPriceMetadataJsonSchema = z.toJSONSchema(
  z.union(currentLlmModelPriceMetadataVariants),
  {
    io: 'output',
    target: 'openapi-3.0',
    unrepresentable: 'any',
  },
);

export const modelRequestSwaggerSchema: FastifySchema = {
  response: {
    200: {
      type: 'array',
      description: 'Default response',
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
    },
    ...SWAGGER_DEFAULT_RESPONSES_SCHEMA,
  },
  summary: 'List models for the current api key and project',
  description:
    'Lists text, image, embedding, safety, and speech models. Speech model voices are available in modelConfig.voices; supportedImageFormats lists image capabilities.',
  security: [{ bearerAuth: [] }],
};
