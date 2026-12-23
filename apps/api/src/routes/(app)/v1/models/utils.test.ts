import type { LlmModelWithSecrets } from '@ais-chat/api-database';
import { describe, expect, it } from 'vitest';

import { obscureModels, toOpenAIModelList } from './utils';

const baseModel: LlmModelWithSecrets = {
  id: 'model-1',
  provider: 'openai',
  name: 'gpt-4',
  displayName: 'GPT-4',
  description: 'A test model',
  setting: { apiKey: 'sk-secret', baseUrl: 'https://api.openai.com/v1', provider: 'openai' },
  priceMetadata: {
    type: 'text',
    completionTokenPriceInCentPer1MillionTokens: 1,
    promptTokenPriceInCentPer1MillionTokens: 1,
  },
  createdAt: new Date('2025-01-01'),
  supportedImageFormats: [],
  imageGenerationConfig: null,
  modelConfig: null,
  additionalParameters: {},
  isNew: false,
  isDeleted: false,
  useBifrost: true,
  safetyFilterEnabled: true,
  vendor: null,
  reasoning: null,
};

describe('obscureModels', () => {
  it('removes setting from each model', () => {
    const result = obscureModels([baseModel]);
    expect(result).toHaveLength(1);
    expect(result[0]).not.toHaveProperty('setting');
  });

  it('preserves all other model fields', () => {
    const [obscured] = obscureModels([baseModel]);
    expect(obscured).toMatchObject({
      id: 'model-1',
      name: 'gpt-4',
      displayName: 'GPT-4',
      provider: 'openai',
      description: 'A test model',
    });
  });

  it('returns empty array for empty input', () => {
    expect(obscureModels([])).toEqual([]);
  });

  it('only exposes voices from speech model configuration', () => {
    const speechModel = {
      ...baseModel,
      modelConfig: {
        voices: [{ name: 'alloy', displayName: 'Alloy' }],
        useAzureSpeechEndpoint: true,
      },
    } as LlmModelWithSecrets;

    expect(obscureModels([speechModel])[0]?.modelConfig).toEqual({
      voices: [{ name: 'alloy', displayName: 'Alloy' }],
    });
  });

  it('preserves null model configuration', () => {
    expect(obscureModels([baseModel])[0]?.modelConfig).toBeNull();
  });

  it('does not expose the model setting', () => {
    expect(obscureModels([baseModel])[0]).not.toHaveProperty('setting');
  });
});

describe('toOpenAIModelList', () => {
  it('returns an OpenAI model list with the model name as id', () => {
    const list = toOpenAIModelList([{ ...baseModel, vendor: 'openai' }]);

    expect(list.object).toBe('list');
    expect(list.data[0]).toMatchObject({
      id: 'gpt-4',
      object: 'model',
      created: 1735689600,
      owned_by: 'openai',
      displayName: 'GPT-4',
    });
    expect(list.data[0]).not.toHaveProperty('setting');
  });
});
