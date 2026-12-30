import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AiGenerationError, ApiKeyUnusableError, InvalidModelError } from '../errors';
import { generateTextWithBilling } from './index';
import type { AiModel, TokenUsage } from './types';

// Mock all dependencies
vi.mock('./providers', () => ({
  generateText: vi.fn(),
}));

vi.mock('../api-keys/billing', () => ({
  billTextGenerationUsageToApiKey: vi.fn(),
}));

vi.mock('../api-keys/access', () => ({
  assertApiKeyCanUseModel: vi.fn(),
}));

vi.mock('../api-keys/model-access', () => ({
  hasAccessToModel: vi.fn(),
}));

vi.mock('../models', () => ({
  getTextModelById: vi.fn(),
}));

import { assertApiKeyCanUseModel } from '../api-keys/access';
import { billTextGenerationUsageToApiKey } from '../api-keys/billing';
import { getTextModelById } from '../models';
import { generateText } from './providers';

const mockGenerateText = vi.mocked(generateText);
const mockBillTextGenerationUsageToApiKey = vi.mocked(billTextGenerationUsageToApiKey);
const mockAssertApiKeyCanUseModel = vi.mocked(assertApiKeyCanUseModel);
const mockGetTextModelById = vi.mocked(getTextModelById);

describe('generateTextWithBilling', () => {
  const mockModel = {
    id: 'model-123',
    name: 'test-model',
    priceMetadata: {
      type: 'text',
      promptTokenPriceInCentPer1MillionTokens: 100,
      completionTokenPriceInCentPer1MillionTokens: 200,
    },
  } as AiModel;

  const mockUsage: TokenUsage = {
    completionTokens: 50,
    promptTokens: 100,
    totalTokens: 150,
  };

  const mockTextResponse = {
    text: 'Generated text response',
    usage: mockUsage,
  };

  const mockMessages = [
    { role: 'system' as const, content: 'You are a helpful assistant' },
    { role: 'user' as const, content: 'Hello' },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should successfully generate text with billing', async () => {
    mockGetTextModelById.mockResolvedValue(mockModel);
    mockGenerateText.mockResolvedValue(mockTextResponse);
    mockBillTextGenerationUsageToApiKey.mockResolvedValue(50);

    const result = await generateTextWithBilling('model-123', mockMessages, 'api-key-123');

    expect(mockGetTextModelById).toHaveBeenCalledWith('model-123');
    expect(mockAssertApiKeyCanUseModel).toHaveBeenCalledWith('api-key-123', mockModel, 'text');
    expect(mockGenerateText).toHaveBeenCalledWith(mockModel, mockMessages, undefined);
    expect(mockBillTextGenerationUsageToApiKey).toHaveBeenCalledWith(
      'api-key-123',
      mockModel,
      mockUsage,
    );
    expect(result).toEqual({
      ...mockTextResponse,
      modelId: 'model-123',
      priceInCents: 50,
      // Falls back to Bifrost and the billing model's name since the provider response omitted them.
      provider: 'bifrost',
      modelName: 'test-model',
    });
  });

  it('should not generate when the API key check fails', async () => {
    mockGetTextModelById.mockResolvedValue(mockModel);
    mockAssertApiKeyCanUseModel.mockRejectedValueOnce(
      new ApiKeyUnusableError({ apiKeyId: 'api-key-123', reason: 'Api key is expired' }),
    );

    await expect(generateTextWithBilling('model-123', mockMessages, 'api-key-123')).rejects.toThrow(
      ApiKeyUnusableError,
    );

    expect(mockGenerateText).not.toHaveBeenCalled();
    expect(mockBillTextGenerationUsageToApiKey).not.toHaveBeenCalled();
  });

  it('should wrap non-AiGenerationError errors', async () => {
    mockGetTextModelById.mockResolvedValue(mockModel);
    mockGenerateText.mockRejectedValue(new Error('Network error'));

    await expect(generateTextWithBilling('model-123', mockMessages, 'api-key-123')).rejects.toThrow(
      AiGenerationError,
    );

    await expect(generateTextWithBilling('model-123', mockMessages, 'api-key-123')).rejects.toThrow(
      'Text generation failed: Network error',
    );

    expect(mockBillTextGenerationUsageToApiKey).not.toHaveBeenCalled();
  });

  it('should not wrap AiGenerationError errors', async () => {
    mockGetTextModelById.mockResolvedValue(mockModel);
    const originalError = new InvalidModelError('Original error');
    mockGenerateText.mockRejectedValue(originalError);

    await expect(generateTextWithBilling('model-123', mockMessages, 'api-key-123')).rejects.toThrow(
      originalError,
    );

    expect(mockBillTextGenerationUsageToApiKey).not.toHaveBeenCalled();
  });

  it('should handle string errors during generation', async () => {
    mockGetTextModelById.mockResolvedValue(mockModel);
    mockGenerateText.mockRejectedValue('String error');

    await expect(generateTextWithBilling('model-123', mockMessages, 'api-key-123')).rejects.toThrow(
      'Text generation failed: String error',
    );
  });
});
