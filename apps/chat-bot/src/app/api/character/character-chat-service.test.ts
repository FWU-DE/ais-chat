import type { runAgentLoop } from '@ais-chat/ai-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChatMessage } from '@/types/chat';
import { decodeChatStreamEvent } from '@/utils/streaming';

const mocks = vi.hoisted(() => ({
  runAgentLoopMock: vi.fn(),
  checkTextInputSafetyMock: vi.fn(),
  getUserAndContextByUserIdMock: vi.fn(),
  checkProductAccessMock: vi.fn(),
  sharedCharacterChatHasReachedTokenPointsLimitMock: vi.fn(),
  sharedChatHasExpiredMock: vi.fn(),
  userHasReachedTokenPointsLimitMock: vi.fn(),
  getModelAndApiKeyWithResultMock: vi.fn(),
  getSafetyModelMock: vi.fn(),
  getChatModelSelectionMock: vi.fn(),
  dbGetCharacterByIdAndInviteCodeMock: vi.fn(),
  dbUpdateTokenUsageByCharacterChatIdMock: vi.fn(),
  dbGetRelatedCharacterFilesMock: vi.fn(),
  sendRabbitmqEventMock: vi.fn(),
  constructNewMessageEventMock: vi.fn(),
  constructTokenBudgetExceededEventMock: vi.fn(),
  constructCharacterSystemPromptMock: vi.fn(),
  convertToAiCoreMessagesMock: vi.fn(),
  determineImageAttachmentTypeForModelMock: vi.fn(),
  enrichMessagesWithImageDataMock: vi.fn(),
  limitChatHistoryMock: vi.fn(),
  annotateMessageAttachmentNamesMock: vi.fn(),
  logErrorMock: vi.fn(),
  buildToolsMock: vi.fn(),
  createImageAttachmentsForConversationMock: vi.fn(),
  ingestWebContentMock: vi.fn(),
  resolveAgentNameForTracingMock: vi.fn(),
  combineSharedRelatedFilesMock: vi.fn(),
  prepareSharedChatConversationMock: vi.fn(),
  persistSharedChatResponseMock: vi.fn(),
  isWebSearchEnabledForEntityMock: vi.fn(),
}));

vi.mock('@ais-chat/ai-core', () => ({
  runAgentLoop: mocks.runAgentLoopMock,
  TokenPointsExceededError: class TokenPointsExceededError extends Error {},
  SharedChatExpiredError: class SharedChatExpiredError extends Error {},
  ResponsibleAIError: class ResponsibleAIError extends Error {
    static is(error: unknown): error is Error {
      return Boolean(
        error &&
        typeof error === 'object' &&
        'name' in error &&
        error.name === 'ResponsibleAIError',
      );
    }
  },
}));

vi.mock('@ais-chat/ai-core/chat/safety', () => ({
  checkTextInputSafety: mocks.checkTextInputSafetyMock,
}));

vi.mock('@/auth/utils', () => ({
  getUserAndContextByUserId: mocks.getUserAndContextByUserIdMock,
}));

vi.mock('@/utils/vidis/access', () => ({
  checkProductAccess: mocks.checkProductAccessMock,
}));

vi.mock('@shared/image-generation/image-generation-service', () => ({
  getImageModelsWithDefault: async () => ({ defaultImageModel: { id: 'image' } }),
}));

vi.mock('@shared/users/usage', () => ({
  sharedCharacterChatHasReachedTokenPointsLimit:
    mocks.sharedCharacterChatHasReachedTokenPointsLimitMock,
  sharedChatHasExpired: mocks.sharedChatHasExpiredMock,
  userHasReachedTokenPointsLimit: mocks.userHasReachedTokenPointsLimitMock,
}));

vi.mock('../utils/utils', () => ({
  getModelAndApiKeyWithResult: mocks.getModelAndApiKeyWithResultMock,
  getSafetyModel: mocks.getSafetyModelMock,
}));

vi.mock('../utils/model-circuit-breaker', () => ({
  getChatModelSelection: mocks.getChatModelSelectionMock,
}));

vi.mock('@shared/db/functions/character', () => ({
  dbGetCharacterByIdAndInviteCode: mocks.dbGetCharacterByIdAndInviteCodeMock,
  dbUpdateTokenUsageByCharacterChatId: mocks.dbUpdateTokenUsageByCharacterChatIdMock,
}));

vi.mock('@shared/db/functions/files', () => ({
  dbGetRelatedCharacterFiles: mocks.dbGetRelatedCharacterFilesMock,
}));

vi.mock('@shared/rabbitmq/send', () => ({
  sendRabbitmqEvent: mocks.sendRabbitmqEventMock,
}));

vi.mock('@shared/rabbitmq/events/new-message', () => ({
  constructNewMessageEvent: mocks.constructNewMessageEventMock,
}));

vi.mock('@shared/rabbitmq/events/budget-exceeded', () => ({
  constructTokenBudgetExceededEvent: mocks.constructTokenBudgetExceededEventMock,
}));

vi.mock('./system-prompt', () => ({
  constructCharacterSystemPrompt: mocks.constructCharacterSystemPromptMock,
}));

vi.mock('../chat/utils', () => ({
  convertToAiCoreMessages: mocks.convertToAiCoreMessagesMock,
  determineImageAttachmentTypeForModel: mocks.determineImageAttachmentTypeForModelMock,
  enrichMessagesWithImageData: mocks.enrichMessagesWithImageDataMock,
  limitChatHistory: mocks.limitChatHistoryMock,
  annotateMessageAttachmentNames: mocks.annotateMessageAttachmentNamesMock,
}));

vi.mock('@shared/logging', () => ({
  logError: mocks.logErrorMock,
}));

vi.mock('../chat/build-tools', () => ({
  buildTools: mocks.buildToolsMock,
  toolActivityRegistry: {},
}));

vi.mock('../file-operations/preprocess-image', () => ({
  createImageAttachmentsForConversation: mocks.createImageAttachmentsForConversationMock,
}));

vi.mock('../rag/ingestWebContent', () => ({
  ingestWebContent: mocks.ingestWebContentMock,
}));

vi.mock('../utils/agent-name', () => ({
  resolveAgentNameForTracing: mocks.resolveAgentNameForTracingMock,
}));

vi.mock('../shared-chat/shared-chat-file-service', () => ({
  combineSharedRelatedFiles: mocks.combineSharedRelatedFilesMock,
}));

vi.mock('../shared-chat/shared-chat-conversation-service', () => ({
  prepareSharedChatConversation: mocks.prepareSharedChatConversationMock,
}));

vi.mock('../chat/websearch', () => ({
  isWebSearchEnabledForEntity: mocks.isWebSearchEnabledForEntityMock,
}));

const model = {
  id: 'model-1',
  name: 'Test model',
  provider: 'mock-provider',
  supportedImageFormats: [],
};

const safetyModel = {
  id: 'safety-model-1',
  name: 'Safety model',
  provider: 'mock-provider',
  supportedImageFormats: [],
};

const character = {
  id: 'character-1',
  name: 'Character',
  modelId: model.id,
  attachedLinks: ['https://character.example/context'],
  startedBy: 'teacher-1',
  suspended: false,
};

const teacherUserAndContext = {
  id: 'teacher-1',
  userRole: 'teacher',
  federalState: {
    id: 'federal-state-1',
    featureToggles: { isCalculatorEnabled: true },
  },
};

const messages: ChatMessage[] = [
  {
    id: 'message-1',
    role: 'user',
    content: 'Please use https://student.example/resource for context.',
  },
];

async function collectStream(stream: ReadableStream<string>) {
  const reader = stream.getReader();
  const chunks: string[] = [];

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value !== undefined && decodeChatStreamEvent(value) === null) chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return chunks.join('');
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.dbGetCharacterByIdAndInviteCodeMock.mockResolvedValue(character);
  mocks.getUserAndContextByUserIdMock.mockResolvedValue(teacherUserAndContext);
  mocks.checkProductAccessMock.mockReturnValue({ hasAccess: true });
  mocks.getModelAndApiKeyWithResultMock.mockResolvedValue([null, { model, apiKeyId: 'api-key-1' }]);
  mocks.getSafetyModelMock.mockResolvedValue(safetyModel);
  mocks.getChatModelSelectionMock.mockResolvedValue({
    modelIds: [model.id],
    modelName: model.name,
  });
  mocks.sharedChatHasExpiredMock.mockReturnValue(false);
  mocks.sharedCharacterChatHasReachedTokenPointsLimitMock.mockResolvedValue(false);
  mocks.userHasReachedTokenPointsLimitMock.mockResolvedValue(false);
  mocks.dbGetRelatedCharacterFilesMock.mockResolvedValue([]);
  mocks.combineSharedRelatedFilesMock.mockResolvedValue([]);
  mocks.persistSharedChatResponseMock.mockResolvedValue(undefined);
  mocks.prepareSharedChatConversationMock.mockImplementation(
    ({ userMessage, fileIds }: { userMessage: ChatMessage; fileIds?: string[] }) => ({
      conversation: { id: 'session-1', shareId: 'share-1', imageGenerationCount: 0 },
      fileIds,
      messages: [userMessage],
      persistResponse: mocks.persistSharedChatResponseMock,
    }),
  );
  mocks.ingestWebContentMock.mockResolvedValue({ processedUrls: [], errorUrls: [] });
  mocks.isWebSearchEnabledForEntityMock.mockReturnValue(true);
  mocks.buildToolsMock.mockReturnValue({ toolRegistry: {} });
  mocks.constructCharacterSystemPromptMock.mockReturnValue('system-prompt');
  mocks.limitChatHistoryMock.mockImplementation(
    (incomingMessages: ChatMessage[]) => incomingMessages,
  );
  mocks.annotateMessageAttachmentNamesMock.mockImplementation(
    (incomingMessages: ChatMessage[]) => incomingMessages,
  );
  mocks.determineImageAttachmentTypeForModelMock.mockReturnValue('url');
  mocks.createImageAttachmentsForConversationMock.mockResolvedValue([]);
  mocks.enrichMessagesWithImageDataMock.mockImplementation(
    (incomingMessages: ChatMessage[]) => incomingMessages,
  );
  mocks.convertToAiCoreMessagesMock.mockImplementation(
    (_systemPrompt: string, incomingMessages: ChatMessage[]) => incomingMessages,
  );
  mocks.dbUpdateTokenUsageByCharacterChatIdMock.mockResolvedValue(undefined);
  mocks.constructNewMessageEventMock.mockReturnValue({ type: 'new-message' });
  mocks.sendRabbitmqEventMock.mockResolvedValue(undefined);
  mocks.runAgentLoopMock.mockImplementation(
    ({ onComplete }: Parameters<typeof runAgentLoop>[0]) => {
      void onComplete({
        usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
        priceInCents: 4,
        modelId: model.id,
        modelUsages: [
          {
            modelId: model.id,
            usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
            priceInCents: 4,
            provider: model.provider,
            modelName: model.name,
          },
        ],
        agentLoopMessages: [{ role: 'assistant', content: 'shared response' }],
      });
    },
  );
});

describe('sendCharacterMessage', () => {
  it('ingests attached links and URLs from shared user messages', async () => {
    const { sendCharacterMessage } = await import('./character-chat-service');

    const result = await sendCharacterMessage({
      characterId: character.id,
      inviteCode: 'invite-code',
      userMessage: messages[0]!,
    });

    await collectStream(result.stream);

    expect(mocks.getModelAndApiKeyWithResultMock).toHaveBeenCalledWith({
      modelId: character.modelId,
      federalStateId: teacherUserAndContext.federalState.id,
    });
    expect(mocks.ingestWebContentMock).toHaveBeenCalledWith({
      urls: ['https://character.example/context'],
      federalStateId: teacherUserAndContext.federalState.id,
    });
    expect(mocks.buildToolsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        user: expect.objectContaining({
          federalState: expect.objectContaining({ featureToggles: { isCalculatorEnabled: true } }),
        }),
      }),
    );
  });

  const bird = '![Bird](attachment://bird)';
  const fallback = '![](attachment://bird)';

  it.each([
    { outcome: 'complete', text: '', expected: fallback },
    { outcome: 'complete', text: 'Done', expected: 'Done' },
    { outcome: 'model error', text: '', expected: fallback },
    { outcome: 'model error', text: 'Here', expected: `Here\n\n${fallback}` },
    { outcome: 'model error', text: bird, expected: bird },
    { outcome: 'cancelled', text: 'Here', expected: `Here\n\n${fallback}` },
    { outcome: 'save error', text: bird, expected: bird },
  ])(
    'recovers missing images only when needed and charges once ($outcome, text "$text")',
    async ({ outcome, text, expected }) => {
      const { sendCharacterMessage } = await import('./character-chat-service');
      mocks.dbGetCharacterByIdAndInviteCodeMock.mockResolvedValue({
        ...character,
        imageGenerationLimit: 2,
      });
      mocks.getUserAndContextByUserIdMock.mockResolvedValue({
        ...teacherUserAndContext,
        federalState: {
          ...teacherUserAndContext.federalState,
          featureToggles: { isImageGenerationEnabled: true },
        },
      });
      if (outcome === 'save error') {
        mocks.persistSharedChatResponseMock.mockRejectedValueOnce(new Error('Save failed'));
      }
      mocks.runAgentLoopMock.mockImplementationOnce(() => {});

      const { stream } = await sendCharacterMessage({
        characterId: character.id,
        inviteCode: 'invite-code',
        sharedSessionId: 'session-1',
        userMessage: messages[0]!,
      });
      const agent: Parameters<typeof runAgentLoop>[0] = mocks.runAgentLoopMock.mock.calls[0]![0];
      agent.onToolResult?.({
        name: 'generate_image',
        toolCallId: 'generate',
        result: { fileId: 'bird' } as object,
      });
      if (text) agent.onTextChunk(text);
      const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
      const image = {
        usage,
        priceInCents: 7,
        modelId: 'image',
        provider: model.provider,
        modelName: 'image',
      };
      const billed = { usage, priceInCents: 7, modelUsages: [image] };
      if (outcome === 'cancelled') await stream.cancel();
      if (outcome === 'model error') {
        await agent.onError(new Error('Model failed'), billed);
      } else {
        await agent.onComplete({
          ...billed,
          modelId: model.id,
          agentLoopMessages: [{ role: 'assistant', content: text }],
        });
      }
      if (outcome !== 'cancelled') expect(await collectStream(stream)).toBe(expected);

      expect(mocks.buildToolsMock).toHaveBeenCalledWith(
        expect.objectContaining({
          imageGeneration: {
            model: { id: 'image' },
            quota: { shared: true, conversationId: 'session-1', limit: 2 },
          },
        }),
      );
      expect(mocks.persistSharedChatResponseMock).toHaveBeenCalledWith(
        expect.objectContaining({
          generatedImageId: 'bird',
          agentLoopMessages: [{ role: 'assistant', content: expected }],
        }),
      );
      expect(mocks.dbUpdateTokenUsageByCharacterChatIdMock).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          userId: character.startedBy,
          characterId: character.id,
          modelId: 'image',
          costsInCent: 7,
        }),
      );
    },
  );

  it('forwards fileIds to shared file service', async () => {
    const { sendCharacterMessage } = await import('./character-chat-service');

    await sendCharacterMessage({
      characterId: character.id,
      inviteCode: 'invite-code',
      userMessage: messages[0]!,
      fileIds: ['file-1', 'file-2'],
      sharedSessionId: 'session-1',
    });

    expect(mocks.combineSharedRelatedFilesMock).toHaveBeenCalledWith({
      relatedFileEntities: [],
      fileIds: ['file-1', 'file-2'],
      sharedSessionId: 'session-1',
    });
  });

  it('passes allowWebTools=false to buildTools when websearch is disabled', async () => {
    const { sendCharacterMessage } = await import('./character-chat-service');
    mocks.isWebSearchEnabledForEntityMock.mockReturnValue(false);
    mocks.buildToolsMock.mockReturnValue({ toolRegistry: {} });

    await sendCharacterMessage({
      characterId: character.id,
      inviteCode: 'invite-code',
      userMessage: messages[0]!,
    });

    expect(mocks.isWebSearchEnabledForEntityMock).toHaveBeenCalledWith(character);
    expect(mocks.buildToolsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        allowWebTools: false,
      }),
    );
  });
});
