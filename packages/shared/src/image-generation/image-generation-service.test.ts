import type { LlmModel } from '@ais-chat/api-database';
import { dbGetLlmModelsByFederalStateId } from '@shared/db/functions/llm-model';
import { getStaticModelAssignments } from '@shared/llm-models/llm-model-service';
import { expect, it, vi } from 'vitest';

import { getImageModelsWithDefault } from './image-generation-service';

vi.mock('@shared/llm-models/llm-model-service', () => ({ getStaticModelAssignments: vi.fn() }));
vi.mock('@shared/db/functions/llm-model', () => ({ dbGetLlmModelsByFederalStateId: vi.fn() }));

const imageModels = ['a', 'b'].map((id) => ({ id, priceMetadata: { type: 'image' } }) as LlmModel);

it.each([
  { models: imageModels, configured: 'b', expected: 'b' },
  { models: imageModels, configured: 'unavailable', expected: 'a' },
  { models: imageModels, configured: undefined, expected: 'a' },
  { models: [], configured: 'b', expected: undefined },
])('selects $expected for default $configured', async ({ models, configured, expected }) => {
  vi.mocked(dbGetLlmModelsByFederalStateId).mockResolvedValue(models);
  vi.mocked(getStaticModelAssignments, { partial: true }).mockResolvedValue(
    configured ? { 'default-image': configured } : undefined,
  );

  const result = await getImageModelsWithDefault('state');
  expect(result.defaultImageModel?.id).toBe(expected);
  expect(result.imageModels).toEqual(models);
});
