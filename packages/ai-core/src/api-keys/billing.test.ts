import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiModel as TextAiModel } from '../chat/types';
import type { AiModel } from '../images/types';
import type { AiModel as SpeechAiModel } from '../speech/types';
import {
  billImageGenerationUsageToApiKey,
  billSpeechUsageToApiKey,
  billTextGenerationUsageToApiKey,
  calculatePriceInCentBySpeechModelAndUsage,
  isApiKeyOverQuota,
} from './billing';

// Mock the api-database functions
vi.mock('@ais-chat/api-database', () => ({
  dbCreateImageGenerationUsage: vi.fn(),
  dbCreateCompletionUsage: vi.fn(),
  dbGetApiKeyLimit: vi.fn(),
  dbGetCompletionUsageCostsSinceStartOfCurrentMonth: vi.fn(),
  dbGetImageGenerationUsageCostsSinceStartOfCurrentMonth: vi.fn(),
}));

import {
  dbCreateCompletionUsage,
  dbCreateImageGenerationUsage,
  dbGetApiKeyLimit,
  dbGetCompletionUsageCostsSinceStartOfCurrentMonth,
  dbGetImageGenerationUsageCostsSinceStartOfCurrentMonth,
} from '@ais-chat/api-database';

const mockDbCreateImageGenerationUsage = vi.mocked(dbCreateImageGenerationUsage);
const mockDbCreateCompletionUsage = vi.mocked(dbCreateCompletionUsage);
const mockDbGetApiKeyLimit = vi.mocked(dbGetApiKeyLimit);
const mockDbGetCompletionUsageCostsSinceStartOfCurrentMonth = vi.mocked(
  dbGetCompletionUsageCostsSinceStartOfCurrentMonth,
);
const mockDbGetImageGenerationUsageCostsSinceStartOfCurrentMonth = vi.mocked(
  dbGetImageGenerationUsageCostsSinceStartOfCurrentMonth,
);

describe('billImageGenerationUsageToApiKey', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    undefined,
    { input_text_tokens: 0, input_image_tokens: 0, output_image_tokens: 0 },
    { input_text_tokens: 100, input_image_tokens: 200, output_image_tokens: 300 },
  ])('bills per-image pricing regardless of gateway usage %j', async (usage) => {
    const apiKeyId = 'test-api-key-123';
    const imageModel: AiModel = {
      id: 'model-123',
      name: 'test-model',
      priceMetadata: {
        type: 'image',
        pricePerImageInCent: 50,
      },
    } as AiModel;

    mockDbCreateImageGenerationUsage.mockResolvedValue(undefined as never);

    const result = await billImageGenerationUsageToApiKey(apiKeyId, imageModel, usage);

    expect(result).toBe(50);
    expect(mockDbCreateImageGenerationUsage).toHaveBeenCalledWith({
      apiKeyId: 'test-api-key-123',
      modelId: 'model-123',
      costsInCent: 50,
    });
  });

  it('should bill token-based image generation usage successfully', async () => {
    const apiKeyId = 'test-api-key-123';
    const imageModel: AiModel = {
      id: 'model-789',
      name: 'token-image-model',
      displayName: 'Token Image Model',
      priceMetadata: {
        type: 'image',
        inputTextTokenPriceInCentPer1MillionTokens: 1,
        inputImageTokenPriceInCentPer1MillionTokens: 4,
        outputTextTokenPriceInCentPer1MillionTokens: 2,
        outputImageTokenPriceInCentPer1MillionTokens: 3,
      },
    } as AiModel;

    const usage = {
      input_text_tokens: 1_000_000,
      input_image_tokens: 1_000_000,
      output_text_tokens: 1_000_000,
      output_image_tokens: 1_000_000,
    };

    mockDbCreateImageGenerationUsage.mockResolvedValue(undefined as never);

    const result = await billImageGenerationUsageToApiKey(apiKeyId, imageModel, usage);

    expect(result).toBe(10);
    expect(mockDbCreateImageGenerationUsage).toHaveBeenCalledWith({
      apiKeyId: 'test-api-key-123',
      modelId: 'model-789',
      costsInCent: 10,
    });
  });

  it('rejects missing usage for token-priced models without recording a charge', async () => {
    const imageModel = {
      id: 'token-model',
      displayName: 'Token Model',
      priceMetadata: {
        type: 'image',
        inputTextTokenPriceInCentPer1MillionTokens: 1,
        inputImageTokenPriceInCentPer1MillionTokens: 4,
        outputTextTokenPriceInCentPer1MillionTokens: 2,
        outputImageTokenPriceInCentPer1MillionTokens: 3,
      },
    } as AiModel;

    await expect(billImageGenerationUsageToApiKey('api-key', imageModel)).rejects.toThrow(
      'requires usage for token-based billing',
    );
    expect(mockDbCreateImageGenerationUsage).not.toHaveBeenCalled();
  });

  it('should throw an error if model is not an image model', async () => {
    const apiKeyId = 'test-api-key-123';
    const nonImageModel: AiModel = {
      id: 'model-456',
      name: 'text-model',
      displayName: 'Text Model',
      priceMetadata: {
        type: 'text',
      },
    } as AiModel;

    await expect(billImageGenerationUsageToApiKey(apiKeyId, nonImageModel)).rejects.toThrow(
      'Model Text Model is not an image model',
    );

    expect(mockDbCreateImageGenerationUsage).not.toHaveBeenCalled();
  });
});

describe('speech billing', () => {
  it('calculates and records character usage', async () => {
    const model = {
      id: 'speech-model',
      priceMetadata: { type: 'speech', priceInCentPer1MillionCharacters: 250 },
    } as SpeechAiModel;
    const usage = { characters: 2_000_000 };
    mockDbCreateCompletionUsage.mockResolvedValue(undefined as never);

    expect(
      calculatePriceInCentBySpeechModelAndUsage({
        priceMetadata: model.priceMetadata as never,
        usage,
      }),
    ).toBe(500);
    await expect(billSpeechUsageToApiKey('api-key', model, usage)).resolves.toBe(500);
    expect(mockDbCreateCompletionUsage).toHaveBeenCalledWith({
      apiKeyId: 'api-key',
      modelId: 'speech-model',
      usage: { completionTokens: 0, promptTokens: 0, totalTokens: 0 },
      costsInCent: 500,
    });
  });
});

describe('billing precision', () => {
  it('bills speech without floating point noise', () => {
    const result = calculatePriceInCentBySpeechModelAndUsage({
      priceMetadata: { priceInCentPer1MillionCharacters: 4.4 },
      usage: { characters: 167 },
    });

    expect(result).toBe(0.0007348);
  });

  it('bills token-based image generation without floating point noise', async () => {
    const imageModel = {
      id: 'model-789',
      priceMetadata: {
        type: 'image',
        inputTextTokenPriceInCentPer1MillionTokens: 4.4,
        inputImageTokenPriceInCentPer1MillionTokens: 33.44,
        outputTextTokenPriceInCentPer1MillionTokens: 1.7,
        outputImageTokenPriceInCentPer1MillionTokens: 21.25,
      },
    } as AiModel;
    mockDbCreateImageGenerationUsage.mockResolvedValue(undefined as never);

    const result = await billImageGenerationUsageToApiKey('api-key', imageModel, {
      input_text_tokens: 168,
      input_image_tokens: 21,
      output_text_tokens: 3,
      output_image_tokens: 7,
    });

    expect(result).toBe(0.00159529);
  });
});

describe('billTextGenerationUsageToApiKey', () => {
  const usage = {
    promptTokens: 1_000_000,
    completionTokens: 100_000,
    totalTokens: 1_100_000,
    cachedPromptTokens: 300_000,
  };
  const textModel = (cachePrice?: number) =>
    ({
      id: 'text-model',
      priceMetadata: {
        type: 'text',
        promptTokenPriceInCentPer1MillionTokens: 10,
        completionTokenPriceInCentPer1MillionTokens: 50,
        ...(cachePrice === undefined
          ? {}
          : { cachedPromptTokenPriceInCentPer1MillionTokens: cachePrice }),
      },
    }) as TextAiModel;

  it('bills cached tokens at the cache price and passes the whole usage on', async () => {
    mockDbCreateCompletionUsage.mockResolvedValue(undefined as never);

    const price = await billTextGenerationUsageToApiKey('api-key', textModel(1), usage);

    expect(price).toBeCloseTo(12.3);
    expect(mockDbCreateCompletionUsage).toHaveBeenCalledWith({
      apiKeyId: 'api-key',
      modelId: 'text-model',
      usage,
    });
  });

  it('bills cached tokens at the full price for a model without cache prices', async () => {
    mockDbCreateCompletionUsage.mockResolvedValue(undefined as never);

    const price = await billTextGenerationUsageToApiKey('api-key', textModel(), usage);

    expect(price).toBeCloseTo(15);
  });
});

describe('isApiKeyOverQuota', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return false when usage is below limit', async () => {
    const apiKeyId = 'test-api-key-123';

    mockDbGetApiKeyLimit.mockResolvedValue({ limitInCent: 10000 } as never);
    mockDbGetCompletionUsageCostsSinceStartOfCurrentMonth.mockResolvedValue(3000 as never);
    mockDbGetImageGenerationUsageCostsSinceStartOfCurrentMonth.mockResolvedValue(2000 as never);

    const result = await isApiKeyOverQuota(apiKeyId);

    expect(result).toBe(false);
    expect(mockDbGetApiKeyLimit).toHaveBeenCalledWith(apiKeyId);
    expect(mockDbGetCompletionUsageCostsSinceStartOfCurrentMonth).toHaveBeenCalledWith({
      apiKeyId,
    });
    expect(mockDbGetImageGenerationUsageCostsSinceStartOfCurrentMonth).toHaveBeenCalledWith({
      apiKeyId,
    });
  });

  it('should return true when usage exceeds limit', async () => {
    const apiKeyId = 'test-api-key-123';

    mockDbGetApiKeyLimit.mockResolvedValue({ limitInCent: 5000 } as never);
    mockDbGetCompletionUsageCostsSinceStartOfCurrentMonth.mockResolvedValue(4000 as never);
    mockDbGetImageGenerationUsageCostsSinceStartOfCurrentMonth.mockResolvedValue(2000 as never);

    const result = await isApiKeyOverQuota(apiKeyId);

    expect(result).toBe(true);
  });

  it('should return false when usage exactly equals limit', async () => {
    const apiKeyId = 'test-api-key-123';

    mockDbGetApiKeyLimit.mockResolvedValue({ limitInCent: 5000 } as never);
    mockDbGetCompletionUsageCostsSinceStartOfCurrentMonth.mockResolvedValue(3000 as never);
    mockDbGetImageGenerationUsageCostsSinceStartOfCurrentMonth.mockResolvedValue(2000 as never);

    const result = await isApiKeyOverQuota(apiKeyId);

    expect(result).toBe(false);
  });

  it('should throw an error if API key is not found', async () => {
    const apiKeyId = 'non-existent-key';

    mockDbGetApiKeyLimit.mockResolvedValue(null as never);

    await expect(isApiKeyOverQuota(apiKeyId)).rejects.toThrow(
      'API key not found: non-existent-key',
    );
  });
});
