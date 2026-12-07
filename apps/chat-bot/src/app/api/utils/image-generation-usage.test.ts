import { TokenPointsExceededError } from '@ais-chat/ai-core';
import type { LlmModel } from '@ais-chat/api-database';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  constructNewMessageEvent: vi.fn(() => ({ type: 'usage-event' })),
  constructTokenBudgetExceededEvent: vi.fn(() => ({ type: 'budget-event' })),
  dbInsertConversationUsage: vi.fn(),
  generateImageWithBilling: vi.fn(),
  sendRabbitmqEvent: vi.fn(),
  userHasReachedTokenPointsLimit: vi.fn(),
}));

vi.mock('@ais-chat/ai-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ais-chat/ai-core')>()),
  generateImageWithBilling: mocks.generateImageWithBilling,
}));
vi.mock('@shared/db/functions/token-usage', () => ({
  dbInsertConversationUsage: mocks.dbInsertConversationUsage,
}));
vi.mock('@shared/rabbitmq', () => ({
  constructNewMessageEvent: mocks.constructNewMessageEvent,
  constructTokenBudgetExceededEvent: mocks.constructTokenBudgetExceededEvent,
  sendRabbitmqEvent: mocks.sendRabbitmqEvent,
}));
vi.mock('@shared/users/usage', () => ({
  userHasReachedTokenPointsLimit: mocks.userHasReachedTokenPointsLimit,
}));

import { generateBilledImage } from './image-generation-usage';

const user = {
  id: 'user-id',
  userRole: 'teacher',
  federalState: { id: 'state-id' },
} as Parameters<typeof generateBilledImage>[0]['user'];
const model = {
  id: 'model-id',
  name: 'image-model',
  provider: 'bifrost',
} as LlmModel;
const conversation = { id: 'conversation-id', characterId: null };

describe('generateBilledImage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userHasReachedTokenPointsLimit.mockResolvedValue(false);
    mocks.dbInsertConversationUsage.mockResolvedValue(undefined);
    mocks.sendRabbitmqEvent.mockResolvedValue(undefined);
    mocks.generateImageWithBilling.mockResolvedValue({
      data: ['image-data'],
      priceInCents: 1.5,
      provider: 'azure',
      modelName: 'real-image-model',
    });
  });

  it('checks budget, generates, records usage and reports the real serving model', async () => {
    const onGenerationAttempt = vi.fn();
    const options = { size: '1024x1024', abortSignal: new AbortController().signal };

    const result = await generateBilledImage({
      user,
      usageConversationId: conversation.id,
      eventConversation: conversation,
      model,
      prompt: '  a paper kite  ',
      apiKeyId: 'api-key-id',
      options,
      safetyModelName: 'safety-model',
      onGenerationAttempt,
    });

    expect(mocks.userHasReachedTokenPointsLimit).toHaveBeenCalledWith({ user });
    expect(onGenerationAttempt).toHaveBeenCalledOnce();
    expect(mocks.generateImageWithBilling).toHaveBeenCalledWith(
      model.id,
      'a paper kite',
      'api-key-id',
      options,
      'safety-model',
    );
    expect(mocks.dbInsertConversationUsage).toHaveBeenCalledWith({
      conversationId: conversation.id,
      userId: user.id,
      modelId: model.id,
      completionTokens: 0,
      promptTokens: 0,
      costsInCent: 1.5,
    });
    expect(mocks.constructNewMessageEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'azure',
        modelName: 'real-image-model',
        conversation,
      }),
    );
    expect(result.data).toEqual(['image-data']);
  });

  it('reports exhausted budget before provider work begins', async () => {
    mocks.userHasReachedTokenPointsLimit.mockResolvedValue(true);
    const onGenerationAttempt = vi.fn();

    await expect(
      generateBilledImage({
        user,
        usageConversationId: conversation.id,
        eventConversation: conversation,
        model,
        prompt: 'a paper kite',
        apiKeyId: 'api-key-id',
        onGenerationAttempt,
      }),
    ).rejects.toBeInstanceOf(TokenPointsExceededError);

    expect(mocks.constructTokenBudgetExceededEvent).toHaveBeenCalledWith({ user });
    expect(mocks.sendRabbitmqEvent).toHaveBeenCalledWith({ type: 'budget-event' });
    expect(onGenerationAttempt).not.toHaveBeenCalled();
    expect(mocks.generateImageWithBilling).not.toHaveBeenCalled();
    expect(mocks.dbInsertConversationUsage).not.toHaveBeenCalled();
  });

  it('does not report shared-conversation usage for a standalone generation', async () => {
    await generateBilledImage({
      user,
      usageConversationId: 'standalone-id',
      model,
      prompt: 'a paper kite',
      apiKeyId: 'api-key-id',
    });

    expect(mocks.dbInsertConversationUsage).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: 'standalone-id' }),
    );
    expect(mocks.constructNewMessageEvent).not.toHaveBeenCalled();
  });
});
