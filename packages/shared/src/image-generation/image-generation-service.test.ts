import type { LlmModel } from '@ais-chat/api-database';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findStaticModelByRoleAndFederalStateIdMock: vi.fn(),
}));

vi.mock('@shared/llm-models/llm-model-service', () => ({
  findStaticModelByRoleAndFederalStateId: mocks.findStaticModelByRoleAndFederalStateIdMock,
}));

vi.mock('@shared/db/functions/llm-model', () => ({
  dbGetLlmModelsByFederalStateId: vi.fn(),
}));

import { getDefaultImageModel } from './image-generation-service';

const imageModel = (id: string) =>
  ({ id, name: id, priceMetadata: { type: 'image' } }) as unknown as LlmModel;

describe('getDefaultImageModel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the configured default when it is in the usable image model list', async () => {
    const models = [imageModel('a'), imageModel('b')];
    mocks.findStaticModelByRoleAndFederalStateIdMock.mockResolvedValue({ id: 'b' });

    const result = await getDefaultImageModel({ imageModels: models, federalStateId: 'state-1' });

    expect(result?.id).toBe('b');
  });

  it('falls back to the first usable model when the configured default is no longer an image model', async () => {
    const models = [imageModel('a'), imageModel('b')];
    mocks.findStaticModelByRoleAndFederalStateIdMock.mockResolvedValue({ id: 'text-model' });

    const result = await getDefaultImageModel({ imageModels: models, federalStateId: 'state-1' });

    expect(result?.id).toBe('a');
  });

  it('falls back to the first usable model when no default is configured', async () => {
    mocks.findStaticModelByRoleAndFederalStateIdMock.mockResolvedValue(undefined);

    const result = await getDefaultImageModel({
      imageModels: [imageModel('a')],
      federalStateId: 'state-1',
    });

    expect(result?.id).toBe('a');
  });

  it('returns undefined when the federal state has no usable image model', async () => {
    mocks.findStaticModelByRoleAndFederalStateIdMock.mockResolvedValue({ id: 'text-model' });

    const result = await getDefaultImageModel({ imageModels: [], federalStateId: 'state-1' });

    expect(result).toBeUndefined();
  });
});
