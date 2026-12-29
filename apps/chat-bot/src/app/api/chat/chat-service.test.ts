import type { runAgentLoop } from '@ais-chat/ai-core';
import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import { HELP_MODE_ASSISTANT_ID } from '@shared/db/const';
import { ForbiddenError } from '@shared/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UserAndContext } from '@/auth/types';
import type { ChatMessage } from '@/types/chat';
import { decodeChatStreamEvent } from '@/utils/streaming';

const buildToolsOutput = {
  toolRegistry: {
    web_search: {
      definition: {
        name: 'web_search',
        description: 'web search tool',
        parameters: toolParameters({}),
      },
      handler: vi.fn(),
    },
  },
  tools: [
    {
      name: 'web_search',
      description: 'web search tool',
      parameters: toolParameters({}),
    },
  ],
};

const mocks = vi.hoisted(() => ({
  runAgentLoopMock: vi.fn(),
  checkTextInputSafetyMock: vi.fn(),
  buildToolsMock: vi.fn(),
  isWebSearchEnabledForEntityMock: vi.fn(),
  constructChatSystemPromptMock: vi.fn(),
  getModelAndApiKeyWithResultMock: vi.fn(),
  getImageModelsWithDefaultMock: vi.fn(),
  getAuxiliaryModelMock: vi.fn(),
  getSafetyModelMock: vi.fn(),
  getChatModelSelectionMock: vi.fn(),
  determineImageAttachmentTypeForModelMock: vi.fn(),
  dbGetConversationAndMessagesMock: vi.fn(),
  dbGetOrCreateConversationMock: vi.fn(),
  dbUpdateConversationTitleMock: vi.fn(),
  dbDeleteRegeneratedConversationMessageMock: vi.fn(),
  dbInsertChatContentMock: vi.fn(),
  dbInsertChatContentBatchMock: vi.fn(),
  dbInsertConversationUsageMock: vi.fn(),
  dbUpdateLastUsedModelByUserIdMock: vi.fn(),
  dbGetAttachedFileByEntityIdMock: vi.fn(),
  dbVerifyFileOwnerMock: vi.fn(),
  linkFilesToConversationMock: vi.fn(),
  sendRabbitmqEventMock: vi.fn(),
  constructNewMessageEventMock: vi.fn(),
  constructTokenBudgetExceededEventMock: vi.fn(),
  enrichMessagesWithImageDataMock: vi.fn(),
  convertToAiCoreMessagesMock: vi.fn(),
  getChatTitleMock: vi.fn(),
  limitChatHistoryMock: vi.fn(),
  annotateMessageAttachmentNamesMock: vi.fn(),
  convertMessageModelToMessageMock: vi.fn(),
  extractUrlsMock: vi.fn(),
  createImageAttachmentsForConversationMock: vi.fn(),
  ingestWebContentMock: vi.fn(),
  userHasReachedTokenPointsLimitMock: vi.fn(),
  logErrorMock: vi.fn(),
  getCharacterForChatSessionMock: vi.fn(),
  getCharacterForExistingConversationMock: vi.fn(),
  getLearningScenarioForChatSessionMock: vi.fn(),
  getLearningScenarioForExistingConversationMock: vi.fn(),
  getAssistantForNewChatMock: vi.fn(),
  getAssistantForExistingConversationMock: vi.fn(),
  getPersonalContextForChatMock: vi.fn(),
}));

vi.mock('@ais-chat/ai-core', () => ({
  runAgentLoop: mocks.runAgentLoopMock,
  TokenPointsExceededError: class TokenPointsExceededError extends Error {},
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

vi.mock('./build-tools', () => ({
  buildTools: mocks.buildToolsMock,
  toolActivityRegistry: {},
}));

vi.mock('./websearch', () => ({
  isWebSearchEnabledForEntity: mocks.isWebSearchEnabledForEntityMock,
  isWebSearchAvailable: () => true,
}));

vi.mock('@ais-chat/ai-core/chat/safety', () => ({
  checkTextInputSafety: mocks.checkTextInputSafetyMock,
}));

vi.mock('@shared/image-generation/image-generation-service', () => ({
  getImageModelsWithDefault: mocks.getImageModelsWithDefaultMock,
}));

vi.mock('@shared/users/usage', () => ({
  userHasReachedTokenPointsLimit: mocks.userHasReachedTokenPointsLimitMock,
}));

vi.mock('../utils/utils', () => ({
  getModelAndApiKeyWithResult: mocks.getModelAndApiKeyWithResultMock,
  getAuxiliaryModel: mocks.getAuxiliaryModelMock,
  getSafetyModel: mocks.getSafetyModelMock,
}));

vi.mock('../utils/model-circuit-breaker', () => ({
  getChatModelSelection: mocks.getChatModelSelectionMock,
}));

vi.mock('@shared/db/functions/chat', () => ({
  dbGetConversationAndMessages: mocks.dbGetConversationAndMessagesMock,
  dbGetOrCreateConversation: mocks.dbGetOrCreateConversationMock,
  dbUpdateConversationTitle: mocks.dbUpdateConversationTitleMock,
  dbDeleteRegeneratedConversationMessage: mocks.dbDeleteRegeneratedConversationMessageMock,
  dbInsertChatContent: mocks.dbInsertChatContentMock,
  dbInsertChatContentBatch: mocks.dbInsertChatContentBatchMock,
}));

vi.mock('@shared/db/functions/token-usage', () => ({
  dbInsertConversationUsage: mocks.dbInsertConversationUsageMock,
}));

vi.mock('@shared/db/functions/user', () => ({
  dbUpdateLastUsedModelByUserId: mocks.dbUpdateLastUsedModelByUserIdMock,
}));

vi.mock('@shared/db/functions/files', () => ({
  dbGetAttachedFileByEntityId: mocks.dbGetAttachedFileByEntityIdMock,
  dbVerifyFileOwner: mocks.dbVerifyFileOwnerMock,
  linkFilesToConversation: mocks.linkFilesToConversationMock,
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
  constructChatSystemPrompt: mocks.constructChatSystemPromptMock,
}));

vi.mock('./utils', () => ({
  determineImageAttachmentTypeForModel: mocks.determineImageAttachmentTypeForModelMock,
  enrichMessagesWithImageData: mocks.enrichMessagesWithImageDataMock,
  convertToAiCoreMessages: mocks.convertToAiCoreMessagesMock,
  getChatTitle: mocks.getChatTitleMock,
  limitChatHistory: mocks.limitChatHistoryMock,
  annotateMessageAttachmentNames: mocks.annotateMessageAttachmentNamesMock,
}));

vi.mock('@/utils/chat/messages', () => ({
  convertMessageModelToMessage: mocks.convertMessageModelToMessageMock,
}));

vi.mock('../utils/extract-urls', () => ({
  extractUrls: mocks.extractUrlsMock,
}));

vi.mock('../file-operations/preprocess-image', () => ({
  createImageAttachmentsForConversation: mocks.createImageAttachmentsForConversationMock,
}));

vi.mock('../rag/ingestWebContent', () => ({
  ingestWebContent: mocks.ingestWebContentMock,
}));

vi.mock('@shared/logging', () => ({
  logError: mocks.logErrorMock,
}));

vi.mock('@shared/characters/character-service', () => ({
  getCharacterForChatSession: mocks.getCharacterForChatSessionMock,
  getCharacterForExistingConversation: mocks.getCharacterForExistingConversationMock,
}));

vi.mock('@shared/learning-scenarios/learning-scenario-service', () => ({
  getLearningScenarioForChatSession: mocks.getLearningScenarioForChatSessionMock,
  getLearningScenarioForExistingConversation: mocks.getLearningScenarioForExistingConversationMock,
}));

vi.mock('@shared/users/user-settings-service', () => ({
  getPersonalContextForChat: mocks.getPersonalContextForChatMock,
}));

vi.mock('@shared/assistants/assistant-service', () => ({
  getAssistantForNewChat: mocks.getAssistantForNewChatMock,
  getAssistantForExistingConversation: mocks.getAssistantForExistingConversationMock,
}));

const mainModel = {
  id: 'model-main',
  name: 'Main model',
  provider: 'mock-provider',
  supportedImageFormats: [],
};

const auxiliaryModel = {
  id: 'model-aux',
  name: 'Auxiliary model',
  provider: 'mock-provider',
  supportedImageFormats: [],
};

const safetyModel = {
  id: 'model-safety',
  name: 'Safety model',
  provider: 'mock-provider',
  supportedImageFormats: [],
};

const conversation = {
  id: 'conversation-1',
  name: 'Existing conversation',
  type: 'chat',
};

const conversationObject = {
  conversation,
  messages: [{ id: 'existing-message' }],
};

const messages: ChatMessage[] = [
  { id: 'message-1', role: 'user', content: 'Earlier question' },
  { id: 'message-2', role: 'assistant', content: 'Earlier answer' },
  { id: 'message-3', role: 'user', content: 'Current question' },
];

function createUser(): UserAndContext {
  return {
    id: 'user-1',
    userRole: 'teacher',
    federalState: {
      id: 'federal-state-1',
      supportContacts: null,
      chatStorageTime: 120,
      featureToggles: {
        isStudentAccessEnabled: true,
        isCharacterEnabled: true,
        isSharedChatEnabled: true,
        isCustomGptEnabled: true,
        isShareTemplateWithSchoolEnabled: true,
        isImageGenerationEnabled: true,
        isCalculatorEnabled: true,
      },
    },
  } as UserAndContext;
}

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

async function collectTextStream(stream: ReadableStream<string>) {
  const reader = stream.getReader();
  const chunks: string[] = [];

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value !== undefined && decodeChatStreamEvent(value) === null) {
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return chunks.join('');
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.getModelAndApiKeyWithResultMock.mockImplementation(
    async ({ modelId }: { modelId: string }) => {
      if (modelId === mainModel.id) {
        return [null, { model: mainModel, apiKeyId: 'api-main' }];
      }

      if (modelId === auxiliaryModel.id) {
        return [null, { model: auxiliaryModel, apiKeyId: 'api-aux' }];
      }

      throw new Error(`Unexpected model id: ${modelId}`);
    },
  );
  mocks.getImageModelsWithDefaultMock.mockResolvedValue({});
  mocks.getAuxiliaryModelMock.mockResolvedValue(auxiliaryModel);
  mocks.getSafetyModelMock.mockResolvedValue(safetyModel);
  mocks.getChatModelSelectionMock.mockImplementation(
    async ({ model }: { model: typeof mainModel }) => ({
      modelIds: [model.id],
      modelName: model.name,
    }),
  );
  mocks.dbGetOrCreateConversationMock.mockResolvedValue(conversation as never);
  let conversationLookupCount = 0;
  mocks.dbGetConversationAndMessagesMock.mockImplementation(async () => {
    conversationLookupCount += 1;
    return conversationLookupCount === 1 ? undefined : conversationObject;
  });
  mocks.userHasReachedTokenPointsLimitMock.mockResolvedValue(false);
  mocks.extractUrlsMock.mockResolvedValue([]);
  mocks.ingestWebContentMock.mockResolvedValue({ processedUrls: [], errorUrls: [] });
  mocks.dbGetAttachedFileByEntityIdMock.mockResolvedValue([]);
  mocks.dbVerifyFileOwnerMock.mockResolvedValue(true);
  mocks.limitChatHistoryMock.mockImplementation(
    (incoming: ChatMessage[] | { messages: ChatMessage[] }) =>
      Array.isArray(incoming) ? incoming : incoming.messages,
  );
  mocks.annotateMessageAttachmentNamesMock.mockImplementation(
    (incomingMessages: ChatMessage[]) => incomingMessages,
  );
  mocks.convertMessageModelToMessageMock.mockImplementation((incomingMessages) => incomingMessages);
  mocks.enrichMessagesWithImageDataMock.mockImplementation((messages: ChatMessage[]) => messages);
  mocks.createImageAttachmentsForConversationMock.mockResolvedValue([]);
  mocks.convertToAiCoreMessagesMock.mockImplementation(
    (_systemPrompt: unknown, messages: unknown[]) => messages,
  );
  mocks.constructChatSystemPromptMock.mockResolvedValue('system-prompt');
  mocks.getPersonalContextForChatMock.mockResolvedValue(undefined);
  mocks.determineImageAttachmentTypeForModelMock.mockImplementation(() => 'url');
  mocks.dbInsertChatContentMock.mockResolvedValue(undefined);
  mocks.dbInsertConversationUsageMock.mockResolvedValue(undefined);
  mocks.dbUpdateLastUsedModelByUserIdMock.mockResolvedValue(undefined);
  mocks.dbUpdateConversationTitleMock.mockResolvedValue(undefined);
  mocks.linkFilesToConversationMock.mockResolvedValue(undefined);
  mocks.sendRabbitmqEventMock.mockResolvedValue(undefined);
  mocks.constructNewMessageEventMock.mockReturnValue({ type: 'new-message' });
  mocks.constructTokenBudgetExceededEventMock.mockReturnValue({ type: 'budget-exceeded' });
  mocks.getChatTitleMock.mockResolvedValue('Generated title');
  mocks.logErrorMock.mockImplementation(() => undefined);
  mocks.isWebSearchEnabledForEntityMock.mockReturnValue(true);
  mocks.buildToolsMock.mockReturnValue(buildToolsOutput as never);
  mocks.checkTextInputSafetyMock.mockResolvedValue(undefined);
  mocks.runAgentLoopMock.mockImplementation(
    ({ onTextChunk, onComplete, toolRegistry }: Parameters<typeof runAgentLoop>[0]) => {
      expect(toolRegistry).toEqual(buildToolsOutput.toolRegistry);

      onTextChunk('agentic chunk');
      void onComplete({
        usage: { promptTokens: 11, completionTokens: 22, totalTokens: 33 },
        priceInCents: 44,
        modelId: mainModel.id,
        modelUsages: [
          {
            modelId: mainModel.id,
            usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
            priceInCents: 4,
            provider: mainModel.provider,
            modelName: mainModel.name,
          },
        ],
        agentLoopMessages: [{ role: 'assistant', content: 'agentic chunk' }],
      });
    },
  );
});

describe('sendChatMessage', () => {
  it('throws responsible AI errors before creating the response stream', async () => {
    const safetyError = new Error('Input was blocked by the safety model');
    safetyError.name = 'ResponsibleAIError';
    mocks.checkTextInputSafetyMock.mockRejectedValueOnce(safetyError);

    const { sendChatMessage } = await import('./chat-service');
    await expect(
      sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        user: createUser(),
      }),
    ).rejects.toMatchObject({
      name: 'ResponsibleAIError',
      message: 'Input was blocked by the safety model',
    });
    expect(mocks.buildToolsMock).not.toHaveBeenCalled();
    expect(mocks.runAgentLoopMock).not.toHaveBeenCalled();
  });

  it('retains earlier image IDs in the model prompt when history is trimmed', async () => {
    const file = { id: 'upload-1', name: 'upload.pdf', conversationMessageId: 'message-3' };
    mocks.getImageModelsWithDefaultMock.mockResolvedValueOnce({
      defaultImageModel: { id: 'image' },
    });
    const earlier = { id: 'old-image', name: 'forest.png', conversationMessageId: 'message-1' };
    mocks.dbGetAttachedFileByEntityIdMock.mockResolvedValue([file, earlier]);
    mocks.limitChatHistoryMock.mockImplementationOnce((history: ChatMessage[]) =>
      history.slice(-1),
    );
    mocks.annotateMessageAttachmentNamesMock.mockImplementation((incoming: ChatMessage[]) =>
      incoming.map((message) =>
        message.id === 'message-3'
          ? { ...message, content: `${message.content}\n<attachments>` }
          : message,
      ),
    );

    const { sendChatMessage } = await import('./chat-service');
    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
      fileIds: ['upload-1'],
    });
    await collectStream(result.stream);

    expect(mocks.convertToAiCoreMessagesMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.arrayContaining([
        expect.objectContaining({ content: expect.stringMatching(/<attachments>.*old-image/s) }),
      ]),
    );
    expect(mocks.dbInsertChatContentMock).toHaveBeenCalledWith(
      expect.objectContaining({ content: 'Current question' }),
    );
  });

  it('rejects unauthorized files before mutating the conversation', async () => {
    mocks.dbVerifyFileOwnerMock.mockResolvedValue(false);

    const { sendChatMessage } = await import('./chat-service');

    await expect(
      sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        user: createUser(),
        fileIds: ['unauthorized-file'],
      }),
    ).rejects.toThrow(ForbiddenError);

    expect(mocks.dbInsertChatContentMock).not.toHaveBeenCalled();
    expect(mocks.linkFilesToConversationMock).not.toHaveBeenCalled();
  });

  it('runs the agentic chat pipeline and persists the assistant message', async () => {
    const { sendChatMessage } = await import('./chat-service');

    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
    });

    const streamedText = await collectTextStream(result.stream);

    expect(mocks.buildToolsMock).toHaveBeenCalledTimes(1);
    expect(mocks.buildToolsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        user: expect.objectContaining({
          federalState: expect.objectContaining({
            featureToggles: expect.objectContaining({ isCalculatorEnabled: true }),
          }),
        }),
      }),
    );
    expect(mocks.extractUrlsMock).toHaveBeenCalledTimes(1);
    expect(mocks.ingestWebContentMock).toHaveBeenCalledTimes(1);
    expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({
        activeToolDefinitions: [buildToolsOutput.toolRegistry.web_search.definition],
      }),
    );
    expect(streamedText).toBe('agentic chunk');

    expect(mocks.dbInsertChatContentBatchMock).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          id: result.messageId,
          role: 'assistant',
        }),
      ]),
    );
  });

  it.each([
    { type: 'chat', enabled: true, model: { id: 'image' }, expected: true },
    { type: 'chat', enabled: true, model: undefined, expected: false },
    { type: 'chat', enabled: false, model: { id: 'image' }, expected: false },
    { type: 'image-generation', enabled: true, model: { id: 'image' }, expected: false },
  ])(
    'offers the image model for $type, toggle=$enabled, model=$model',
    async ({ type, enabled, model, expected }) => {
      const { sendChatMessage } = await import('./chat-service');
      const user = createUser();
      user.federalState.featureToggles.isImageGenerationEnabled = enabled;
      mocks.dbGetOrCreateConversationMock.mockResolvedValue({ ...conversation, type });
      mocks.getImageModelsWithDefaultMock.mockResolvedValue({ defaultImageModel: model });
      const result = await sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        user,
      });
      await collectStream(result.stream);
      expect(mocks.getImageModelsWithDefaultMock).toHaveBeenCalledTimes(
        type === 'chat' && enabled ? 1 : 0,
      );
      expect(mocks.buildToolsMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageModel: expected ? model : undefined }),
      );
    },
  );

  it.each(['complete', 'error'])('keeps billed usage if linking fails on %s', async (outcome) => {
    mocks.linkFilesToConversationMock.mockRejectedValueOnce(new Error('Link failed'));
    mocks.runAgentLoopMock.mockImplementationOnce(
      ({ onToolResult, onComplete, onError }: Parameters<typeof runAgentLoop>[0]) => {
        onToolResult?.({
          name: 'generate_image',
          toolCallId: 'generate',
          result: { fileId: 'file_generated' } as object,
        });
        const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
        const image = {
          modelId: 'image',
          provider: 'mock',
          modelName: 'image',
          usage,
          priceInCents: 7,
        };
        const billed = { usage, priceInCents: 7, modelUsages: [image] };
        if (outcome === 'error') return onError(new Error('Chat failed'), billed);
        onComplete({
          ...billed,
          modelId: mainModel.id,
          agentLoopMessages: [{ role: 'assistant', content: 'Done' }],
        });
      },
    );

    const { sendChatMessage } = await import('./chat-service');
    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
    });
    await collectStream(result.stream);

    expect(mocks.linkFilesToConversationMock).toHaveBeenCalledExactlyOnceWith({
      conversationMessageId: result.messageId,
      conversationId: conversation.id,
      fileIds: ['file_generated'],
    });
    expect(mocks.dbInsertConversationUsageMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ modelId: 'image', costsInCent: 7 }),
    );
  });

  it('persists usage that was already billed when the generation fails', async () => {
    mocks.runAgentLoopMock.mockImplementationOnce(
      ({ onError }: Parameters<typeof runAgentLoop>[0]) => {
        void onError(new Error('provider exploded'), {
          usage: { promptTokens: 11, completionTokens: 22, totalTokens: 33 },
          priceInCents: 44,
          modelUsages: [
            {
              modelId: mainModel.id,
              usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
              priceInCents: 4,
              provider: mainModel.provider,
              modelName: mainModel.name,
            },
          ],
        });
      },
    );

    const { sendChatMessage } = await import('./chat-service');
    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
    });

    expect(decodeChatStreamEvent(await collectStream(result.stream))).toEqual({
      type: 'error',
      error: { name: 'UnexpectedError', message: 'Unexpected Error' },
    });

    expect(mocks.dbInsertConversationUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        modelId: mainModel.id,
        promptTokens: 1,
        completionTokens: 2,
        costsInCent: 4,
      }),
    );
    expect(mocks.sendRabbitmqEventMock).toHaveBeenCalled();
  });

  it('persists retrieve_entire_file tool calls and results', async () => {
    mocks.runAgentLoopMock.mockImplementationOnce(
      ({ onComplete }: Parameters<typeof runAgentLoop>[0]) => {
        void onComplete({
          usage: { promptTokens: 11, completionTokens: 22, totalTokens: 33 },
          priceInCents: 44,
          modelId: mainModel.id,
          modelUsages: [],
          agentLoopMessages: [
            {
              role: 'assistant',
              content: 'Let me look.',
              toolCalls: [
                {
                  id: 'call-retrieve-entire-file',
                  name: 'retrieve_entire_file',
                  arguments: '{"fileName":"Arbeitsblatt.pdf"}',
                },
                {
                  id: 'call-web-search',
                  name: 'web_search',
                  arguments: '{"query":"test"}',
                },
              ],
            },
            {
              role: 'tool',
              content: 'file content',
              toolCallId: 'call-retrieve-entire-file',
            },
            {
              role: 'tool',
              content: 'search content',
              toolCallId: 'call-web-search',
            },
            { role: 'assistant', content: 'agentic chunk' },
          ],
        });
      },
    );

    const { sendChatMessage } = await import('./chat-service');

    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
    });

    await collectStream(result.stream);

    const insertedMessages = mocks.dbInsertChatContentBatchMock.mock.calls[0]?.[0] as Array<{
      role: string;
      toolCallId?: string | null;
      toolCalls?: Array<{ name: string }> | null;
      orderNumber: number;
    }>;

    expect(insertedMessages).toHaveLength(4);
    expect(insertedMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: 'assistant',
          toolCalls: expect.arrayContaining([
            expect.objectContaining({
              name: 'retrieve_entire_file',
            }),
            expect.objectContaining({
              name: 'web_search',
            }),
          ]),
        }),
        expect.objectContaining({
          role: 'tool',
          toolCallId: 'call-retrieve-entire-file',
        }),
        expect.objectContaining({
          role: 'tool',
          toolCallId: 'call-web-search',
        }),
        expect.objectContaining({
          role: 'assistant',
          id: result.messageId,
          content: 'agentic chunk',
          isLegacyAggregatedContent: false,
        }),
      ]),
    );
  });

  it('reuses an existing conversation via the ForExistingConversation lookup', async () => {
    const characterId = 'character-1';
    const existingConversationObject = {
      conversation: { ...conversation, characterId, learningScenarioId: null, assistantId: null },
      messages: [{ id: 'existing-message' }],
    };
    mocks.dbGetConversationAndMessagesMock.mockReset();
    mocks.dbGetConversationAndMessagesMock.mockResolvedValue(existingConversationObject as never);
    mocks.dbGetOrCreateConversationMock.mockResolvedValue({
      ...conversation,
      characterId,
      learningScenarioId: null,
      assistantId: null,
    } as never);
    mocks.getCharacterForExistingConversationMock.mockResolvedValue({ suspended: false } as never);

    const { sendChatMessage } = await import('./chat-service');

    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      characterId,
      user: createUser(),
    });

    await collectStream(result.stream);

    expect(mocks.getCharacterForExistingConversationMock).toHaveBeenCalledWith({
      characterId,
      conversationId: conversation.id,
      user: expect.anything(),
    });
    expect(mocks.getCharacterForChatSessionMock).not.toHaveBeenCalled();
    expect(mocks.getImageModelsWithDefaultMock).not.toHaveBeenCalled();
  });

  it('throws when conversation context ids do not match', async () => {
    const { sendChatMessage } = await import('./chat-service');

    mocks.dbGetOrCreateConversationMock.mockResolvedValue({
      ...conversation,
      characterId: 'character-1',
      learningScenarioId: null,
      assistantId: null,
    } as never);

    await expect(
      sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        user: createUser(),
      }),
    ).rejects.toThrow('Conversation not found');
  });

  it('throws when character is suspended', async () => {
    const { sendChatMessage } = await import('./chat-service');

    const characterId = 'character-1';
    mocks.dbGetOrCreateConversationMock.mockResolvedValue({
      ...conversation,
      characterId,
      learningScenarioId: null,
      assistantId: null,
    } as never);
    mocks.getCharacterForChatSessionMock.mockResolvedValue({ suspended: true } as never);

    await expect(
      sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        characterId,
        user: createUser(),
      }),
    ).rejects.toThrow('Character not found');
  });

  it('throws when learning scenario is suspended', async () => {
    const { sendChatMessage } = await import('./chat-service');

    const learningScenarioId = 'learning-scenario-1';
    mocks.dbGetOrCreateConversationMock.mockResolvedValue({
      ...conversation,
      characterId: null,
      learningScenarioId,
      assistantId: null,
    } as never);
    mocks.getLearningScenarioForChatSessionMock.mockResolvedValue({ suspended: true } as never);

    await expect(
      sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        learningScenarioId,
        user: createUser(),
      }),
    ).rejects.toThrow('Learning scenario not found');
  });

  it('throws when assistant is suspended', async () => {
    const { sendChatMessage } = await import('./chat-service');

    const assistantId = 'assistant-1';
    mocks.dbGetOrCreateConversationMock.mockResolvedValue({
      ...conversation,
      characterId: null,
      learningScenarioId: null,
      assistantId,
    } as never);
    mocks.getAssistantForNewChatMock.mockResolvedValue({ suspended: true } as never);

    await expect(
      sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        assistantId,
        user: createUser(),
      }),
    ).rejects.toThrow('Assistant not found');
  });
});

describe('Message preparation helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('handleRegenerationProcessing', () => {
    it('deletes regenerated messages and filters conversation messages', async () => {
      const { handleRegenerationProcessing } = await import('./chat-service');

      const conversationId = 'conv-1';
      const latestStoredUserMsg = { id: 'msg-2', orderNumber: 2, role: 'user' } as any;
      const activeConversationMessages = [
        { id: 'msg-1', orderNumber: 1, role: 'user' },
        { id: 'msg-2', orderNumber: 2, role: 'user' },
        { id: 'msg-3', orderNumber: 3, role: 'assistant' },
      ] as any;

      mocks.dbDeleteRegeneratedConversationMessageMock.mockResolvedValue(undefined);

      const result = await handleRegenerationProcessing({
        conversationId,
        latestStoredUserMsg,
        activeConversationMessages,
      });

      // Should delete messages after orderNumber 2
      expect(mocks.dbDeleteRegeneratedConversationMessageMock).toHaveBeenCalledWith({
        conversationId,
        orderNumber: 2,
      });

      // Should return only messages up to and including orderNumber 2
      expect(result).toHaveLength(2);
      expect(result).toEqual([
        { id: 'msg-1', orderNumber: 1, role: 'user' },
        { id: 'msg-2', orderNumber: 2, role: 'user' },
      ]);
    });

    it('handles single message scenario correctly', async () => {
      const { handleRegenerationProcessing } = await import('./chat-service');

      const conversationId = 'conv-1';
      const latestStoredUserMsg = { id: 'msg-1', orderNumber: 1, role: 'user' } as any;
      const activeConversationMessages = [{ id: 'msg-1', orderNumber: 1, role: 'user' }] as any;

      mocks.dbDeleteRegeneratedConversationMessageMock.mockResolvedValue(undefined);

      const result = await handleRegenerationProcessing({
        conversationId,
        latestStoredUserMsg,
        activeConversationMessages,
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(latestStoredUserMsg);
    });
  });

  describe('prepareMessageForProcessing', () => {
    it('detects new message and calculates correct order number', async () => {
      const { prepareMessageForProcessing } = await import('./chat-service');

      const conversationId = 'conv-1';
      const userMessage: ChatMessage = { id: 'new-msg', role: 'user', content: 'new message' };
      const activeConversationMessages = [
        { id: 'msg-1', orderNumber: 1, role: 'user', content: 'old' },
        { id: 'msg-2', orderNumber: 2, role: 'assistant', content: 'response' },
      ] as any;

      const result = await prepareMessageForProcessing({
        conversationId,
        userMessage,
        activeConversationMessages,
      });

      expect(result.isRegeneration).toBe(false);
      expect(result.userMessageOrderNumber).toBe(3); // latestOrderNumber + 1
      expect(result.conversationMessages).toEqual(activeConversationMessages);
    });

    it('detects regeneration and processes correctly', async () => {
      const { prepareMessageForProcessing } = await import('./chat-service');

      const conversationId = 'conv-1';
      const userMessage: ChatMessage = { id: 'msg-1', role: 'user', content: 'regenerate' };
      const activeConversationMessages = [
        { id: 'msg-1', orderNumber: 1, role: 'user', content: 'old message' },
        { id: 'msg-2', orderNumber: 2, role: 'assistant', content: 'old response' },
        { id: 'msg-3', orderNumber: 3, role: 'assistant', content: 'to be deleted' },
      ] as any;

      mocks.dbDeleteRegeneratedConversationMessageMock.mockResolvedValue(undefined);

      const result = await prepareMessageForProcessing({
        conversationId,
        userMessage,
        activeConversationMessages,
      });

      expect(result.isRegeneration).toBe(true);
      expect(result.userMessageOrderNumber).toBe(1); // reuse existing orderNumber
      expect(result.conversationMessages).toHaveLength(1); // only msg-1
    });

    it('handles empty conversation messages', async () => {
      const { prepareMessageForProcessing } = await import('./chat-service');

      const conversationId = 'conv-1';
      const userMessage: ChatMessage = { id: 'first-msg', role: 'user', content: 'first message' };
      const activeConversationMessages: any[] = [];

      const result = await prepareMessageForProcessing({
        conversationId,
        userMessage,
        activeConversationMessages,
      });

      expect(result.isRegeneration).toBe(false);
      expect(result.userMessageOrderNumber).toBe(1); // 0 + 1
      expect(result.conversationMessages).toEqual([]);
    });
  });
});

describe('sendChatMessage personal context', () => {
  it('fails before building tools and starting the agent loop when loading the personal context fails', async () => {
    mocks.getPersonalContextForChatMock.mockRejectedValue(new Error('settings read failed'));
    const { sendChatMessage } = await import('./chat-service');

    await expect(
      sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        user: createUser(),
      }),
    ).rejects.toThrow('settings read failed');
    expect(mocks.buildToolsMock).not.toHaveBeenCalled();
    expect(mocks.runAgentLoopMock).not.toHaveBeenCalled();
  });

  it('loads the personal context for a general chat and passes it to the system prompt', async () => {
    mocks.getPersonalContextForChatMock.mockResolvedValue('- Ich unterrichte Mathe');
    const user = createUser();
    const { sendChatMessage } = await import('./chat-service');

    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user,
    });
    await collectStream(result.stream);

    expect(mocks.getPersonalContextForChatMock).toHaveBeenCalledWith({
      userId: user.id,
      featureToggles: user.federalState.featureToggles,
    });
    expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({ personalContext: '- Ich unterrichte Mathe' }),
    );
  });

  it('loads the personal context again for every message', async () => {
    const { sendChatMessage } = await import('./chat-service');
    mocks.getPersonalContextForChatMock
      .mockResolvedValueOnce('- Erste Fassung')
      .mockResolvedValueOnce(undefined);

    for (let i = 0; i < 2; i++) {
      const result = await sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        user: createUser(),
      });
      await collectStream(result.stream);
    }

    expect(mocks.getPersonalContextForChatMock).toHaveBeenCalledTimes(2);
    expect(mocks.constructChatSystemPromptMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ personalContext: '- Erste Fassung' }),
    );
    expect(mocks.constructChatSystemPromptMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ personalContext: undefined }),
    );
  });

  it.each([
    [
      'an assistant',
      { assistantId: 'assistant-1' },
      () =>
        mocks.getAssistantForNewChatMock.mockResolvedValue({
          id: 'assistant-1',
          suspended: false,
        } as never),
    ],
    [
      'a character',
      { characterId: 'character-1' },
      () => mocks.getCharacterForChatSessionMock.mockResolvedValue({ suspended: false } as never),
    ],
    [
      'a learning scenario',
      { learningScenarioId: 'learning-scenario-1' },
      () =>
        mocks.getLearningScenarioForChatSessionMock.mockResolvedValue({
          suspended: false,
        } as never),
    ],
  ])('does not load the personal context for a chat with %s', async (_name, ids, setup) => {
    setup();
    mocks.dbGetConversationAndMessagesMock.mockReset();
    mocks.dbGetConversationAndMessagesMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValue(conversationObject as never);
    mocks.dbGetOrCreateConversationMock.mockResolvedValue({
      ...conversation,
      characterId: null,
      learningScenarioId: null,
      assistantId: null,
      ...ids,
    } as never);
    const { sendChatMessage } = await import('./chat-service');

    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
      ...ids,
    });
    await collectStream(result.stream);

    expect(mocks.getPersonalContextForChatMock).not.toHaveBeenCalled();
    expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({ personalContext: undefined }),
    );
  });
});

describe('sendChatMessage image generation in custom chats', () => {
  const customChats = [
    {
      name: 'an assistant',
      ids: { assistantId: 'assistant-1' },
      load: (entity: object) =>
        mocks.getAssistantForNewChatMock.mockResolvedValue({
          id: 'assistant-1',
          suspended: false,
          ...entity,
        } as never),
    },
    {
      name: 'a character',
      ids: { characterId: 'character-1' },
      load: (entity: object) =>
        mocks.getCharacterForChatSessionMock.mockResolvedValue({
          suspended: false,
          ...entity,
        } as never),
    },
    {
      name: 'a learning scenario',
      ids: { learningScenarioId: 'learning-scenario-1' },
      load: (entity: object) =>
        mocks.getLearningScenarioForChatSessionMock.mockResolvedValue({
          suspended: false,
          ...entity,
        } as never),
    },
  ];
  const imageModel = { id: 'image' };

  const imageAnswer = (n: number) => [
    { id: `question-${n}`, role: 'user', content: 'Bild bitte', orderNumber: n * 10 },
    {
      id: `call-${n}`,
      role: 'assistant',
      content: '',
      orderNumber: n * 10 + 1,
      toolCalls: [{ id: `tool-${n}`, name: 'generate_image', arguments: '{}' }],
    },
    { id: `result-${n}`, role: 'tool', content: '{}', orderNumber: n * 10 + 2 },
    { id: `answer-${n}`, role: 'assistant', content: 'Hier', orderNumber: n * 10 + 3 },
  ];

  async function sendInCustomChat({
    chat,
    option,
    toggle = true,
    hasImageModel = true,
    limit = 2,
    storedImageAnswers = 0,
  }: {
    chat: (typeof customChats)[number];
    option: boolean;
    toggle?: boolean;
    hasImageModel?: boolean;
    limit?: number | null;
    storedImageAnswers?: number;
  }) {
    chat.load({ isImageGenerationEnabled: option, imageGenerationLimit: limit });
    const user = createUser();
    user.federalState.featureToggles.isImageGenerationEnabled = toggle;
    mocks.getImageModelsWithDefaultMock.mockResolvedValue({
      defaultImageModel: hasImageModel ? imageModel : undefined,
    });
    mocks.dbGetConversationAndMessagesMock.mockReset();
    mocks.dbGetConversationAndMessagesMock.mockResolvedValueOnce(undefined).mockResolvedValue({
      ...conversationObject,
      messages: Array.from({ length: storedImageAnswers }, (_, i) => imageAnswer(i + 1)).flat(),
    } as never);
    mocks.dbGetOrCreateConversationMock.mockResolvedValue({
      ...conversation,
      characterId: null,
      learningScenarioId: null,
      assistantId: null,
      ...chat.ids,
    } as never);
    const { sendChatMessage } = await import('./chat-service');

    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user,
      ...chat.ids,
    });
    await collectStream(result.stream);
  }
  const hasLimit = (chat: (typeof customChats)[number]) => !('assistantId' in chat.ids);

  describe.each(customChats)('with $name', (chat) => {
    it('offers the image model when the toggle, the option and an image model are there', async () => {
      await sendInCustomChat({ chat, option: true });

      expect(mocks.buildToolsMock).toHaveBeenCalledWith(expect.objectContaining({ imageModel }));
    });

    it('does not offer the image model and says so while the option is off', async () => {
      await sendInCustomChat({ chat, option: false });

      expect(mocks.getImageModelsWithDefaultMock).not.toHaveBeenCalled();
      expect(mocks.buildToolsMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageModel: undefined }),
      );
      expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageGeneration: { kind: 'unavailable' } }),
      );
    });

    it('offers nothing and says nothing while the feature toggle is off, even with the option on', async () => {
      await sendInCustomChat({ chat, option: true, toggle: false });

      expect(mocks.getImageModelsWithDefaultMock).not.toHaveBeenCalled();
      expect(mocks.buildToolsMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageModel: undefined }),
      );
      expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageGeneration: undefined }),
      );
    });

    it('does not offer the image model without an image model of the federal state', async () => {
      await sendInCustomChat({ chat, option: true, hasImageModel: false });

      expect(mocks.buildToolsMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageModel: undefined }),
      );
      expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageGeneration: { kind: 'unavailable' } }),
      );
    });

    it('applies the limit of the custom chat to a logged-in teacher, except for assistants', async () => {
      await sendInCustomChat({ chat, option: true, limit: 3 });

      expect(mocks.buildToolsMock).toHaveBeenCalledWith(expect.objectContaining({ imageModel }));
      expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
        expect.objectContaining({
          imageGeneration: hasLimit(chat) ? { kind: 'remaining', count: 3 } : undefined,
        }),
      );
    });

    it('counts the image answers stored in the conversation of the teacher', async () => {
      await sendInCustomChat({ chat, option: true, limit: 3, storedImageAnswers: 2 });

      expect(mocks.buildToolsMock).toHaveBeenCalledWith(expect.objectContaining({ imageModel }));
      expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
        expect.objectContaining({
          imageGeneration: hasLimit(chat) ? { kind: 'remaining', count: 1 } : undefined,
        }),
      );
    });

    it('withdraws the tool once the limit is used up, except for assistants', async () => {
      await sendInCustomChat({ chat, option: true, limit: 2, storedImageAnswers: 2 });

      expect(mocks.buildToolsMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageModel: hasLimit(chat) ? undefined : imageModel }),
      );
      expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
        expect.objectContaining({
          imageGeneration: hasLimit(chat) ? { kind: 'limit-reached' } : undefined,
        }),
      );
    });

    it('gives a regenerated answer a new attempt because the replaced answer no longer counts', async () => {
      if (!hasLimit(chat)) return;
      chat.load({ isImageGenerationEnabled: true, imageGenerationLimit: 1 });
      const user = createUser();
      mocks.getImageModelsWithDefaultMock.mockResolvedValue({ defaultImageModel: imageModel });
      mocks.dbGetConversationAndMessagesMock.mockReset();
      mocks.dbGetConversationAndMessagesMock.mockResolvedValueOnce(undefined).mockResolvedValue({
        ...conversationObject,
        // The user message is regenerated, so the image answer after it is replaced.
        messages: [
          { ...imageAnswer(1)[0], id: 'message-3', orderNumber: 1 },
          ...imageAnswer(1).slice(1),
        ],
      } as never);
      mocks.dbGetOrCreateConversationMock.mockResolvedValue({
        ...conversation,
        characterId: null,
        learningScenarioId: null,
        assistantId: null,
        ...chat.ids,
      } as never);
      const { sendChatMessage } = await import('./chat-service');

      const result = await sendChatMessage({
        conversationId: conversation.id,
        messages,
        modelId: mainModel.id,
        user,
        ...chat.ids,
      });
      await collectStream(result.stream);

      expect(mocks.buildToolsMock).toHaveBeenCalledWith(expect.objectContaining({ imageModel }));
      expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
        expect.objectContaining({ imageGeneration: { kind: 'remaining', count: 1 } }),
      );
    });

    it('does not cap the images of an assistant, whatever its stored limit', async () => {
      await sendInCustomChat({ chat, option: true, limit: 1, storedImageAnswers: 5 });

      if (hasLimit(chat)) return;
      expect(mocks.buildToolsMock).toHaveBeenCalledWith(expect.objectContaining({ imageModel }));
    });
  });

  it('never offers images in the help assistant', async () => {
    mocks.getAssistantForNewChatMock.mockResolvedValue({
      id: HELP_MODE_ASSISTANT_ID,
      suspended: false,
      isImageGenerationEnabled: true,
    } as never);
    const user = createUser();
    mocks.getImageModelsWithDefaultMock.mockResolvedValue({ defaultImageModel: imageModel });
    mocks.dbGetConversationAndMessagesMock.mockReset();
    mocks.dbGetConversationAndMessagesMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValue(conversationObject as never);
    mocks.dbGetOrCreateConversationMock.mockResolvedValue({
      ...conversation,
      characterId: null,
      learningScenarioId: null,
      assistantId: HELP_MODE_ASSISTANT_ID,
    } as never);
    const { sendChatMessage } = await import('./chat-service');

    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user,
      assistantId: HELP_MODE_ASSISTANT_ID,
    });
    await collectStream(result.stream);

    expect(mocks.getImageModelsWithDefaultMock).not.toHaveBeenCalled();
    expect(mocks.buildToolsMock).toHaveBeenCalledWith(
      expect.objectContaining({ imageModel: undefined }),
    );
    expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({ imageGeneration: undefined }),
    );
  });

  it('keeps the normal chat behavior for the prompt state', async () => {
    mocks.getImageModelsWithDefaultMock.mockResolvedValue({ defaultImageModel: imageModel });
    const { sendChatMessage } = await import('./chat-service');

    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
    });
    await collectStream(result.stream);

    expect(mocks.buildToolsMock).toHaveBeenCalledWith(expect.objectContaining({ imageModel }));
    expect(mocks.constructChatSystemPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({ imageGeneration: undefined }),
    );
  });
});
