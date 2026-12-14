import {
  dbGetGoogleProviderKeySettingsByModelId,
  dbGetModelById,
  dbGetModelByNameAndApiKeyId,
} from '@ais-chat/api-database';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getEmbeddingModelById,
  getEmbeddingModelByName,
  getImageModelById,
  getImageModelByName,
  getSafetyModelById,
  getSafetyModelByName,
  getSpeechModelById,
  getSpeechModelByName,
  getTextModelById,
  getTextModelByName,
} from './index';

vi.mock('@ais-chat/api-database', () => ({
  dbGetModelById: vi.fn(),
  dbGetModelByNameAndApiKeyId: vi.fn(),
  dbGetGoogleProviderKeySettingsByModelId: vi.fn(),
}));

const mockDbGetModelById = vi.mocked(dbGetModelById);
const mockDbGetModelByNameAndApiKeyId = vi.mocked(dbGetModelByNameAndApiKeyId);
const mockDbGetGoogleSettings = vi.mocked(dbGetGoogleProviderKeySettingsByModelId);

const googleSettings = { projectId: 'project', location: 'europe-west3', authCredentials: '{}' };

beforeEach(() => {
  vi.resetAllMocks();
  mockDbGetGoogleSettings.mockResolvedValue(googleSettings);
});

describe.each([
  { type: 'text', byId: getTextModelById, byName: getTextModelByName },
  { type: 'image', byId: getImageModelById, byName: getImageModelByName },
  { type: 'embedding', byId: getEmbeddingModelById, byName: getEmbeddingModelByName },
  { type: 'safety', byId: getSafetyModelById, byName: getSafetyModelByName },
  { type: 'speech', byId: getSpeechModelById, byName: getSpeechModelByName },
])('$type model lookups', ({ type, byId, byName }) => {
  const model = {
    id: 'model-123',
    name: 'test-model',
    priceMetadata: { type },
  };
  const expectedModel = type === 'safety' ? { ...model, googleSettings } : model;

  it('returns a matching model by ID', async () => {
    mockDbGetModelById.mockResolvedValue(model as never);

    await expect(byId(model.id)).resolves.toEqual(expectedModel);
    expect(mockDbGetModelById).toHaveBeenCalledWith(model.id);
  });

  it('returns a matching model by name for the API key', async () => {
    mockDbGetModelByNameAndApiKeyId.mockResolvedValue(model as never);

    await expect(byName(model.name, 'api-key')).resolves.toEqual(expectedModel);
    expect(mockDbGetModelByNameAndApiKeyId).toHaveBeenCalledWith({
      name: model.name,
      apiKeyId: 'api-key',
    });
  });

  it('rejects a missing model by ID', async () => {
    mockDbGetModelById.mockResolvedValue(null as never);

    await expect(byId(model.id)).rejects.toThrow(`Model with id ${model.id} not found`);
  });

  it('rejects a missing model by name', async () => {
    mockDbGetModelByNameAndApiKeyId.mockResolvedValue(null as never);

    await expect(byName(model.name, 'api-key')).rejects.toThrow(
      `No ${type} model with name ${model.name} found for this API key`,
    );
  });

  it('rejects an incorrectly typed model by ID', async () => {
    mockDbGetModelById.mockResolvedValue({
      ...model,
      priceMetadata: { type: type === 'text' ? 'image' : 'text' },
    } as never);

    await expect(byId(model.id)).rejects.toThrow(
      `Model with id ${model.id} is not of type ${type}`,
    );
  });

  it('rejects an incorrectly typed model by name', async () => {
    mockDbGetModelByNameAndApiKeyId.mockResolvedValue({
      ...model,
      priceMetadata: { type: type === 'text' ? 'image' : 'text' },
    } as never);

    await expect(byName(model.name, 'api-key')).rejects.toThrow(
      `Model ${model.name} is not of type ${type}`,
    );
  });
});

describe('safety model lookups', () => {
  const model = { id: 'model-123', name: 'guard', priceMetadata: { type: 'safety' } };

  it('rejects a safety model without exactly one enabled Google provider key', async () => {
    mockDbGetModelById.mockResolvedValue(model as never);
    mockDbGetGoogleSettings.mockResolvedValue(undefined);

    await expect(getSafetyModelById(model.id)).rejects.toThrow(
      `Safety model ${model.id} requires exactly one enabled Google provider key`,
    );
  });
});
