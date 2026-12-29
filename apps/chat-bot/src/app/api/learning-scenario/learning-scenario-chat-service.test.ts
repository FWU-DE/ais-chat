import type { runAgentLoop } from '@ais-chat/ai-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChatMessage } from '@/types/chat';

const mocks = vi.hoisted(() => ({
  runAgentLoopMock: vi.fn(),
  checkTextInputSafetyMock: vi.fn(),
  getUserAndContextByUserIdMock: vi.fn(),
  checkProductAccessMock: vi.fn(),
  sharedChatHasExpiredMock: vi.fn(),
  sharedLearningScenarioChatHasReachedTokenPointsLimitMock: vi.fn(),
  userHasReachedTokenPointsLimitMock: vi.fn(),
  getModelAndApiKeyWithResultMock: vi.fn(),
  getSafetyModelMock: vi.fn(),
  getChatModelSelectionMock: vi.fn(),
  dbGetLearningScenarioByIdAndInviteCodeMock: vi.fn(),
  dbUpdateTokenUsageBySharedLearningScenarioIdMock: vi.fn(),
  dbGetRelatedLearningScenarioFilesMock: vi.fn(),
  sendRabbitmqEventMock: vi.fn(),
  constructNewMessageEventMock: vi.fn(),
  constructTokenBudgetExceededEventMock: vi.fn(),
  constructLearningScenarioSystemPromptMock: vi.fn(),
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
  getSharedChatImageGenerationMock: vi.fn(),
  linkFileToSharedChatConversationMock: vi.fn(),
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

vi.mock('@/auth/utils', () => ({
  getUserAndContextByUserId: mocks.getUserAndContextByUserIdMock,
}));

vi.mock('@ais-chat/ai-core/chat/safety', () => ({
  checkTextInputSafety: mocks.checkTextInputSafetyMock,
}));

vi.mock('@/utils/vidis/access', () => ({
  checkProductAccess: mocks.checkProductAccessMock,
}));

vi.mock('@shared/users/usage', () => ({
  sharedChatHasExpired: mocks.sharedChatHasExpiredMock,
  sharedLearningScenarioChatHasReachedTokenPointsLimit:
    mocks.sharedLearningScenarioChatHasReachedTokenPointsLimitMock,
  userHasReachedTokenPointsLimit: mocks.userHasReachedTokenPointsLimitMock,
}));

vi.mock('../utils/utils', () => ({
  getModelAndApiKeyWithResult: mocks.getModelAndApiKeyWithResultMock,
  getSafetyModel: mocks.getSafetyModelMock,
}));

vi.mock('../utils/model-circuit-breaker', () => ({
  getChatModelSelection: mocks.getChatModelSelectionMock,
}));

vi.mock('@shared/db/functions/learning-scenario', () => ({
  dbGetLearningScenarioByIdAndInviteCode: mocks.dbGetLearningScenarioByIdAndInviteCodeMock,
  dbUpdateTokenUsageBySharedLearningScenarioId:
    mocks.dbUpdateTokenUsageBySharedLearningScenarioIdMock,
}));

vi.mock('@shared/db/functions/files', () => ({
  dbGetRelatedLearningScenarioFiles: mocks.dbGetRelatedLearningScenarioFilesMock,
  linkFileToSharedChatConversation: mocks.linkFileToSharedChatConversationMock,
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
  constructLearningScenarioSystemPrompt: mocks.constructLearningScenarioSystemPromptMock,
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

vi.mock('../shared-chat/shared-chat-image-generation', () => ({
  getSharedChatImageGeneration: mocks.getSharedChatImageGenerationMock,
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

const learningScenario = {
  id: 'learning-scenario-1',
  name: 'Learning scenario',
  modelId: model.id,
  attachedLinks: ['https://scenario.example/context'],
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
    content: 'Please use https://student.example/scenario for context.',
  },
];

async function collectStream(stream: ReadableStream<string>) {
  const reader = stream.getReader();
  const chunks: string[] = [];

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value !== undefined) chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return chunks.join('');
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.dbGetLearningScenarioByIdAndInviteCodeMock.mockResolvedValue(learningScenario);
  mocks.getUserAndContextByUserIdMock.mockResolvedValue(teacherUserAndContext);
  mocks.checkProductAccessMock.mockReturnValue({ hasAccess: true });
  mocks.getModelAndApiKeyWithResultMock.mockResolvedValue([null, { model, apiKeyId: 'api-key-1' }]);
  mocks.getSafetyModelMock.mockResolvedValue(safetyModel);
  mocks.getChatModelSelectionMock.mockResolvedValue({
    modelIds: [model.id],
    modelName: model.name,
  });
  mocks.sharedChatHasExpiredMock.mockReturnValue(false);
  mocks.sharedLearningScenarioChatHasReachedTokenPointsLimitMock.mockResolvedValue(false);
  mocks.userHasReachedTokenPointsLimitMock.mockResolvedValue(false);
  mocks.dbGetRelatedLearningScenarioFilesMock.mockResolvedValue([]);
  mocks.combineSharedRelatedFilesMock.mockResolvedValue([]);
  mocks.persistSharedChatResponseMock.mockResolvedValue(undefined);
  mocks.prepareSharedChatConversationMock.mockImplementation(
    ({ userMessage }: { userMessage: ChatMessage }) => ({
      messages: [userMessage],
      persistResponse: mocks.persistSharedChatResponseMock,
    }),
  );
  mocks.ingestWebContentMock.mockResolvedValue({ processedUrls: [], errorUrls: [] });
  mocks.isWebSearchEnabledForEntityMock.mockReturnValue(true);
  mocks.getSharedChatImageGenerationMock.mockResolvedValue({});
  mocks.linkFileToSharedChatConversationMock.mockResolvedValue(undefined);
  mocks.buildToolsMock.mockReturnValue({ toolRegistry: {} });
  mocks.constructLearningScenarioSystemPromptMock.mockReturnValue('system-prompt');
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
  mocks.dbUpdateTokenUsageBySharedLearningScenarioIdMock.mockResolvedValue(undefined);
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

describe('sendLearningScenarioMessage', () => {
  it('ingests attached links and URLs from shared user messages', async () => {
    const { sendLearningScenarioMessage } = await import('./learning-scenario-chat-service');

    const result = await sendLearningScenarioMessage({
      learningScenarioId: learningScenario.id,
      inviteCode: 'invite-code',
      userMessage: messages[0]!,
    });

    await collectStream(result.stream);

    expect(mocks.getModelAndApiKeyWithResultMock).toHaveBeenCalledWith({
      modelId: learningScenario.modelId,
      federalStateId: teacherUserAndContext.federalState.id,
    });
    expect(mocks.ingestWebContentMock).toHaveBeenCalledWith({
      urls: ['https://scenario.example/context'],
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

  it('forwards fileIds to shared file service', async () => {
    const { sendLearningScenarioMessage } = await import('./learning-scenario-chat-service');

    await sendLearningScenarioMessage({
      learningScenarioId: learningScenario.id,
      inviteCode: 'invite-code',
      userMessage: messages[0]!,
      fileIds: ['file-1', 'file-2'],
      sharedSessionId: 'session-1',
    });

    expect(mocks.combineSharedRelatedFilesMock).toHaveBeenCalledWith({
      relatedFileEntities: [],
      fileIds: ['file-1', 'file-2'],
      sharedSessionId: 'session-1',
      userMessageId: 'message-1',
    });
  });

  it('passes allowWebTools=false to buildTools when websearch is disabled', async () => {
    const { sendLearningScenarioMessage } = await import('./learning-scenario-chat-service');
    mocks.isWebSearchEnabledForEntityMock.mockReturnValue(false);
    mocks.buildToolsMock.mockReturnValue({ toolRegistry: {} });

    await sendLearningScenarioMessage({
      learningScenarioId: learningScenario.id,
      inviteCode: 'invite-code',
      userMessage: messages[0]!,
    });

    expect(mocks.isWebSearchEnabledForEntityMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: learningScenario.id }),
    );
    expect(mocks.buildToolsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        allowWebTools: false,
      }),
    );
  });
});

describe('sendLearningScenarioMessage image generation', () => {
  const imageModel = { id: 'image' };
  const usage = { promptTokens: 1, completionTokens: 2, totalTokens: 3 };
  const modelUsage = (priceInCents: number) => ({
    modelId: model.id,
    usage,
    priceInCents,
    provider: model.provider,
    modelName: model.name,
  });

  function useSession() {
    mocks.prepareSharedChatConversationMock.mockImplementation(
      ({ userMessage }: { userMessage: ChatMessage }) => ({
        sharedSessionId: 'session-1',
        messages: [userMessage],
        persistResponse: mocks.persistSharedChatResponseMock,
      }),
    );
  }

  function completeWith({
    modelUsages = [modelUsage(4)],
    toolResult,
  }: {
    modelUsages?: ReturnType<typeof modelUsage>[];
    toolResult?: object;
  }) {
    mocks.runAgentLoopMock.mockImplementation(
      ({ onToolResult, onComplete }: Parameters<typeof runAgentLoop>[0]) => {
        if (toolResult) {
          onToolResult?.({
            toolCallId: 'call-1',
            name: 'generate_image',
            result: toolResult,
          } as never);
        }
        void onComplete({
          usage,
          priceInCents: 4,
          modelId: model.id,
          modelUsages,
          agentLoopMessages: [{ role: 'assistant', content: 'shared response' }],
        });
      },
    );
  }

  async function send() {
    const { sendLearningScenarioMessage } = await import('./learning-scenario-chat-service');
    const result = await sendLearningScenarioMessage({
      learningScenarioId: learningScenario.id,
      inviteCode: 'invite-code',
      userMessage: messages[0]!,
      sharedSessionId: 'session-1',
    });
    return collectStream(result.stream).catch(() => undefined);
  }

  it('asks for the image generation of the shared chat with the settings and the stored session', async () => {
    useSession();
    await send();

    expect(mocks.getSharedChatImageGenerationMock).toHaveBeenCalledWith({
      federalState: teacherUserAndContext.federalState,
      entity: learningScenario,
      messages: [messages[0]],
    });
  });

  it('offers the image model with the session of the student and tells the LLM the state', async () => {
    useSession();
    mocks.getSharedChatImageGenerationMock.mockResolvedValue({
      imageModel,
      promptState: { kind: 'remaining', count: 2 },
    });
    await send();

    expect(mocks.buildToolsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        imageModel,
        sharedSession: expect.objectContaining({ sharedSessionId: 'session-1' }),
      }),
    );
    expect(mocks.constructLearningScenarioSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({ imageGeneration: { kind: 'remaining', count: 2 } }),
    );
  });

  it('does not offer the image model when the gate says no', async () => {
    useSession();
    mocks.getSharedChatImageGenerationMock.mockResolvedValue({
      promptState: { kind: 'limit-reached' },
    });
    await send();

    expect(mocks.buildToolsMock).toHaveBeenCalledWith(
      expect.objectContaining({ imageModel: undefined }),
    );
    expect(mocks.constructLearningScenarioSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({ imageGeneration: { kind: 'limit-reached' } }),
    );
  });

  it('ties a generated image to the session of the student when the tool returns it', async () => {
    useSession();
    mocks.getSharedChatImageGenerationMock.mockResolvedValue({ imageModel });
    completeWith({ toolResult: { fileId: 'file_generated' } });
    await send();

    expect(mocks.linkFileToSharedChatConversationMock).toHaveBeenCalledExactlyOnceWith({
      fileId: 'file_generated',
      conversationId: 'session-1',
    });
  });

  it('ties nothing to the session when the tool failed', async () => {
    useSession();
    completeWith({ toolResult: { error: 'The image could not be generated.' } });
    await send();

    expect(mocks.linkFileToSharedChatConversationMock).not.toHaveBeenCalled();
  });

  it('saves the answer without the image when tying it to the session fails', async () => {
    useSession();
    mocks.linkFileToSharedChatConversationMock.mockRejectedValueOnce(new Error('link failed'));
    completeWith({ toolResult: { fileId: 'file_generated' } });
    await send();

    expect(mocks.persistSharedChatResponseMock).toHaveBeenCalledWith(
      expect.objectContaining({ generatedImageId: undefined }),
    );
  });

  it('attaches the generated image to the saved answer', async () => {
    useSession();
    completeWith({ toolResult: { fileId: 'file_generated' } });
    await send();

    expect(mocks.persistSharedChatResponseMock).toHaveBeenCalledWith(
      expect.objectContaining({ generatedImageId: 'file_generated' }),
    );
  });

  it('attaches no image when the tool failed', async () => {
    useSession();
    completeWith({ toolResult: { error: 'The image could not be generated.' } });
    await send();

    expect(mocks.persistSharedChatResponseMock).toHaveBeenCalledWith(
      expect.objectContaining({ generatedImageId: undefined }),
    );
  });

  it('keeps the billed usage when saving the answer fails', async () => {
    useSession();
    completeWith({ toolResult: { fileId: 'file_generated' } });
    mocks.persistSharedChatResponseMock.mockRejectedValueOnce(new Error('save failed'));
    await send();

    expect(mocks.dbUpdateTokenUsageBySharedLearningScenarioIdMock).toHaveBeenCalledTimes(1);
    expect(mocks.sendRabbitmqEventMock).toHaveBeenCalledTimes(1);
  });

  it('bills every usage entry even when one of them cannot be saved', async () => {
    useSession();
    completeWith({ modelUsages: [modelUsage(4), modelUsage(7)] });
    mocks.dbUpdateTokenUsageBySharedLearningScenarioIdMock.mockRejectedValueOnce(
      new Error('insert failed'),
    );
    await send();

    expect(mocks.dbUpdateTokenUsageBySharedLearningScenarioIdMock).toHaveBeenCalledTimes(2);
    expect(mocks.dbUpdateTokenUsageBySharedLearningScenarioIdMock).toHaveBeenCalledWith(
      expect.objectContaining({ costsInCent: 7 }),
    );
  });
});
