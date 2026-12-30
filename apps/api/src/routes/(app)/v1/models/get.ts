import { dbGetModelsByApiKeyId } from '@ais-chat/api-database';
import { FastifyReply, FastifyRequest } from 'fastify';

import { usesOpenAIFormat } from '@/openai-format';
import { validateApiKey } from '@/routes/utils';

import { obscureModels, toOpenAIModelList } from './utils';

export async function handler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const apiKey = await validateApiKey(request, reply);

  if (apiKey === undefined) return;

  const models = await dbGetModelsByApiKeyId({ apiKeyId: apiKey.id });

  reply
    .status(200)
    .send(usesOpenAIFormat(request) ? toOpenAIModelList(models) : obscureModels(models));
}
