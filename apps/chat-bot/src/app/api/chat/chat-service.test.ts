import type { runAgentLoop } from '@ais-chat/ai-core';
import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import { ForbiddenError } from '@shared/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UserAndContext } from '@/auth/types';
import type { ChatMessage } from '@/types/chat';
import { TOOL_NAMES } from '@/types/tool-names';
import { decodeChatStreamEvent } from '@/utils/streaming';

import type { GeneratedImageToolOptions } from './tools/generate-image-tool';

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
  getAuxiliaryModelMock: vi.fn(),
  getSafetyModelMock: vi.fn(),
  getChatModelSelectionMock: vi.fn(),
  determineImageAttachmentTypeForModelMock: vi.fn(),
  dbGetConversationAndMessagesMock: vi.fn(),
  dbGetOrCreateConversationMock: vi.fn(),
  dbGetRecentOwnedConversationImagesMock: vi.fn(),
  dbUpdateConversationTitleMock: vi.fn(),
  dbDeleteRegeneratedConversationMessageMock: vi.fn(),
  dbInsertChatContentMock: vi.fn(),
  dbInsertChatContentBatchMock: vi.fn(),
  dbInsertGeneratedImageFileMock: vi.fn(),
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
  getAvailableImageModelsForFederalStateMock: vi.fn(),
  getDefaultImageModelMock: vi.fn(),
  uploadFileToS3Mock: vi.fn(),
  deleteFileFromS3Mock: vi.fn(),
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
}));

vi.mock('@ais-chat/ai-core/chat/safety', () => ({
  checkTextInputSafety: mocks.checkTextInputSafetyMock,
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

vi.mock('@shared/image-generation/image-generation-service', () => ({
  getAvailableImageModelsForFederalState: mocks.getAvailableImageModelsForFederalStateMock,
  getDefaultImageModel: mocks.getDefaultImageModelMock,
}));

vi.mock('@shared/s3', () => ({
  deleteFileFromS3: mocks.deleteFileFromS3Mock,
  uploadFileToS3: mocks.uploadFileToS3Mock,
}));
vi.mock('@shared/random/randomService', () => ({ cnanoid: () => 'image-id' }));

vi.mock('@shared/db/functions/chat', () => ({
  dbGetConversationAndMessages: mocks.dbGetConversationAndMessagesMock,
  dbGetOrCreateConversation: mocks.dbGetOrCreateConversationMock,
  dbGetRecentOwnedConversationImages: mocks.dbGetRecentOwnedConversationImagesMock,
  dbUpdateConversationTitle: mocks.dbUpdateConversationTitleMock,
  dbDeleteRegeneratedConversationMessage: mocks.dbDeleteRegeneratedConversationMessageMock,
  dbInsertChatContent: mocks.dbInsertChatContentMock,
  dbInsertChatContentBatch: mocks.dbInsertChatContentBatchMock,
  dbInsertGeneratedImageFile: mocks.dbInsertGeneratedImageFileMock,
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

const imageModel = {
  id: 'image-model',
  name: 'Image model',
  provider: 'mock-provider',
  supportedImageFormats: ['png'],
  imageGenerationConfig: { aspectRatio: { quadratic: '1024x1024' } },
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

      if (modelId === imageModel.id) {
        return [null, { model: imageModel, apiKeyId: 'api-image' }];
      }

      throw new Error(`Unexpected model id: ${modelId}`);
    },
  );
  mocks.getAuxiliaryModelMock.mockResolvedValue(auxiliaryModel);
  mocks.getSafetyModelMock.mockResolvedValue(safetyModel);
  mocks.getChatModelSelectionMock.mockImplementation(
    async ({ model }: { model: typeof mainModel }) => ({
      modelIds: [model.id],
      modelName: model.name,
    }),
  );
  mocks.dbGetOrCreateConversationMock.mockResolvedValue(conversation as never);
  mocks.dbGetRecentOwnedConversationImagesMock.mockResolvedValue([]);
  mocks.dbInsertGeneratedImageFileMock.mockResolvedValue(undefined);
  mocks.getAvailableImageModelsForFederalStateMock.mockResolvedValue([]);
  mocks.getDefaultImageModelMock.mockResolvedValue(undefined);
  mocks.uploadFileToS3Mock.mockResolvedValue(undefined);
  mocks.deleteFileFromS3Mock.mockResolvedValue(undefined);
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
  }, 20_000);

  it('passes attachment annotations to the model without persisting them', async () => {
    const file = { id: 'upload-1', name: 'upload.pdf', conversationMessageId: 'message-3' };
    mocks.dbGetAttachedFileByEntityIdMock.mockResolvedValue([file]);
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
        expect.objectContaining({ content: expect.stringContaining('<attachments>') }),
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

  it('enables image generation in standard teacher chats and persists the image atomically', async () => {
    const activeConversation = {
      ...conversation,
      type: 'chat',
      characterId: null,
      learningScenarioId: null,
      assistantId: null,
    };
    const teacher = createUser();
    mocks.dbGetOrCreateConversationMock.mockResolvedValueOnce(activeConversation as never);
    mocks.getAvailableImageModelsForFederalStateMock.mockResolvedValue([imageModel]);
    mocks.getDefaultImageModelMock.mockResolvedValue(imageModel);
    let imageGenerationOptions: GeneratedImageToolOptions | undefined;
    mocks.buildToolsMock.mockImplementationOnce(
      (params: { imageGeneration?: GeneratedImageToolOptions }) => {
        imageGenerationOptions = params.imageGeneration;
        return buildToolsOutput as never;
      },
    );
    mocks.runAgentLoopMock.mockImplementationOnce(
      ({ onToolResult, onComplete }: Parameters<typeof runAgentLoop>[0]) => {
        void (async () => {
          const staged = await imageGenerationOptions!.stageImage({
            data: Buffer.from('generated image'),
            altText: 'A red boat',
          });
          const imageReference = `attachment://${encodeURIComponent(staged.fileId)}`;
          const markdown = `![A red boat](${imageReference})`;
          const result = {
            fileId: staged.fileId,
            imageReference,
            markdown,
            altText: 'A red boat',
            usedReferences: false,
            omittedReferenceCount: 0,
          };

          onToolResult?.({ toolCallId: 'image-call', name: TOOL_NAMES.generateImage, result });

          await onComplete?.({
            usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
            priceInCents: 1,
            modelId: mainModel.id,
            modelUsages: [],
            agentLoopMessages: [
              {
                role: 'assistant',
                content: 'I am creating the image.',
                toolCalls: [{ id: 'image-call', name: TOOL_NAMES.generateImage, arguments: '{}' }],
              },
              { role: 'tool', content: JSON.stringify(result), toolCallId: 'image-call' },
              { role: 'assistant', content: markdown },
            ],
          } as never);
        })();
      },
    );

    const { sendChatMessage } = await import('./chat-service');
    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: teacher,
    });
    const stream = await collectStream(result.stream);

    expect(mocks.getAvailableImageModelsForFederalStateMock).toHaveBeenCalledWith({
      federalStateId: teacher.federalState.id,
    });
    expect(mocks.getDefaultImageModelMock).toHaveBeenCalledWith({
      imageModels: [imageModel],
      federalStateId: teacher.federalState.id,
    });
    expect(imageGenerationOptions).toMatchObject({ model: imageModel, apiKeyId: 'api-image' });
    expect(mocks.dbGetRecentOwnedConversationImagesMock).toHaveBeenCalledWith({
      conversationId: activeConversation.id,
      userId: teacher.id,
      limit: 4,
    });
    expect(mocks.dbInsertGeneratedImageFileMock).toHaveBeenCalledWith(
      expect.objectContaining({
        image: expect.objectContaining({
          fileId: 'file_generated_image-id',
          size: Buffer.from('generated image').length,
          conversationMessageId: result.messageId,
        }),
        messages: expect.arrayContaining([
          expect.objectContaining({
            id: result.messageId,
            parameters: {
              generatedImage: { fileId: 'file_generated_image-id', altText: 'A red boat' },
            },
          }),
        ]),
      }),
    );
    expect(mocks.dbInsertChatContentBatchMock).not.toHaveBeenCalled();
    expect(stream).toContain('"type":"generated_image"');
    expect(stream).toContain('file_generated_image-id');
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

  it('saves only an empty placeholder when a standard chat fails after partial output', async () => {
    const partialMessages = [{ role: 'assistant', content: 'Partial answer before the failure' }];
    mocks.runAgentLoopMock.mockImplementationOnce(
      ({ onAgentLoopError }: Parameters<typeof runAgentLoop>[0]) => {
        void onAgentLoopError?.(
          new Error('provider exploded'),
          {
            usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
            priceInCents: 1,
            modelUsages: [],
          },
          partialMessages as never,
        );
      },
    );
    mocks.dbInsertChatContentMock.mockClear();
    mocks.dbInsertChatContentBatchMock.mockClear();

    const { sendChatMessage } = await import('./chat-service');
    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
    });
    await collectStream(result.stream);

    expect(mocks.dbInsertChatContentMock).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'assistant', content: '' }),
    );
    expect(mocks.dbInsertChatContentBatchMock).not.toHaveBeenCalled();
  });

  it('saves only an empty placeholder when an image chat fails before any image is accepted', async () => {
    const activeConversation = {
      ...conversation,
      type: 'chat',
      characterId: null,
      learningScenarioId: null,
      assistantId: null,
    };
    mocks.dbGetOrCreateConversationMock.mockResolvedValueOnce(activeConversation as never);
    mocks.getAvailableImageModelsForFederalStateMock.mockResolvedValue([imageModel]);
    mocks.getDefaultImageModelMock.mockResolvedValue(imageModel);
    mocks.runAgentLoopMock.mockImplementationOnce(
      ({ onAgentLoopError }: Parameters<typeof runAgentLoop>[0]) => {
        void onAgentLoopError?.(
          new Error('provider exploded'),
          {
            usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
            priceInCents: 1,
            modelUsages: [],
          },
          [{ role: 'assistant', content: 'Unrelated partial text' }] as never,
        );
      },
    );
    mocks.dbInsertChatContentMock.mockClear();
    mocks.dbInsertChatContentBatchMock.mockClear();

    const { sendChatMessage } = await import('./chat-service');
    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
    });
    await collectStream(result.stream);

    expect(mocks.dbInsertChatContentMock).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'assistant', content: '' }),
    );
    expect(mocks.dbInsertChatContentBatchMock).not.toHaveBeenCalled();
  });

  it('does not offer image generation when no image model is available', async () => {
    mocks.dbGetOrCreateConversationMock.mockResolvedValueOnce({
      ...conversation,
      type: 'chat',
      characterId: null,
      learningScenarioId: null,
      assistantId: null,
    } as never);
    mocks.getAvailableImageModelsForFederalStateMock.mockResolvedValue([]);
    mocks.getDefaultImageModelMock.mockResolvedValue(undefined);

    const { sendChatMessage } = await import('./chat-service');
    const result = await sendChatMessage({
      conversationId: conversation.id,
      messages,
      modelId: mainModel.id,
      user: createUser(),
    });
    await collectStream(result.stream);

    expect(mocks.getDefaultImageModelMock).toHaveBeenCalled();
    expect(mocks.dbGetRecentOwnedConversationImagesMock).not.toHaveBeenCalled();
    expect(mocks.buildToolsMock.mock.calls.at(-1)?.[0]).toMatchObject({
      imageGeneration: undefined,
    });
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
