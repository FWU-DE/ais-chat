import { TokenPointsExceededError } from '@ais-chat/ai-core/errors';
import type { LlmModel } from '@ais-chat/api-database';
import { NotFoundError } from '@shared/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  checkProductAccess: vi.fn(),
  constructNewMessageEvent: vi.fn(),
  dbDeleteFileAndDetachFromConversation: vi.fn(),
  dbDetachFilesFromConversationMessages: vi.fn(),
  dbDeleteRegeneratedConversationMessage: vi.fn(),
  dbGetFederalStateWithApiKeyIdWithResult: vi.fn(),
  dbGetConversationAndMessages: vi.fn(),
  dbGetOrCreateConversation: vi.fn(),
  dbInsertChatContent: vi.fn(),
  dbInsertConversationUsage: vi.fn(),
  dbInsertFile: vi.fn(),
  deleteFileFromS3: vi.fn(),
  fetchInputImages: vi.fn(),
  generateImageWithBilling: vi.fn(),
  getSafetyModel: vi.fn(),
  getReadOnlySignedUrl: vi.fn(),
  getAvailableImageModelsForFederalState: vi.fn(),
  getUser: vi.fn(),
  linkFilesToConversation: vi.fn(),
  sendRabbitmqEvent: vi.fn(),
  uploadFileToS3: vi.fn(),
  userHasCompletedTraining: vi.fn(),
  userHasReachedTokenPointsLimit: vi.fn(),
}));

vi.mock('@shared/db/functions/chat', () => ({
  dbDeleteRegeneratedConversationMessage: mocks.dbDeleteRegeneratedConversationMessage,
  dbGetConversationAndMessages: mocks.dbGetConversationAndMessages,
  dbGetOrCreateConversation: mocks.dbGetOrCreateConversation,
  dbInsertChatContent: mocks.dbInsertChatContent,
}));
vi.mock('@shared/db/functions/files', () => ({
  dbDeleteFileAndDetachFromConversation: mocks.dbDeleteFileAndDetachFromConversation,
  dbDetachFilesFromConversationMessages: mocks.dbDetachFilesFromConversationMessages,
  dbInsertFile: mocks.dbInsertFile,
  linkFilesToConversation: mocks.linkFilesToConversation,
}));
vi.mock('@shared/db/functions/conversation', () => ({
  dbDeleteConversationByIdAndUserId: vi.fn(),
}));
vi.mock('@shared/s3', () => ({
  deleteFileFromS3: mocks.deleteFileFromS3,
  getReadOnlySignedUrl: mocks.getReadOnlySignedUrl,
  uploadFileToS3: mocks.uploadFileToS3,
}));
vi.mock('@ais-chat/ai-core', async () => {
  const { TokenPointsExceededError } = await import('@ais-chat/ai-core/errors');
  return {
    generateImageWithBilling: mocks.generateImageWithBilling,
    TokenPointsExceededError,
  };
});
vi.mock('@/utils/images/image-generation-input-files', () => ({
  fetchInputImages: mocks.fetchInputImages,
  validateInputFiles: vi.fn(),
}));
vi.mock('@shared/random/randomService', () => ({ cnanoid: () => 'generated-file' }));
vi.mock('@shared/logging', () => ({ logError: vi.fn() }));
vi.mock('@/auth/utils', () => ({
  getUser: mocks.getUser,
  userHasCompletedTraining: mocks.userHasCompletedTraining,
}));
vi.mock('@/app/api/utils/utils', () => ({ getSafetyModel: mocks.getSafetyModel }));
vi.mock('@/utils/vidis/access', () => ({ checkProductAccess: mocks.checkProductAccess }));
vi.mock('@shared/db/functions/federal-state', () => ({
  dbGetFederalStateWithApiKeyIdWithResult: mocks.dbGetFederalStateWithApiKeyIdWithResult,
}));
vi.mock('@shared/db/functions/token-usage', () => ({
  dbInsertConversationUsage: mocks.dbInsertConversationUsage,
}));
vi.mock('@shared/image-generation/image-generation-service', () => ({
  getAvailableImageModelsForFederalState: mocks.getAvailableImageModelsForFederalState,
}));
vi.mock('@shared/users/usage', () => ({
  userHasReachedTokenPointsLimit: mocks.userHasReachedTokenPointsLimit,
}));
vi.mock('@shared/rabbitmq/send', () => ({ sendRabbitmqEvent: mocks.sendRabbitmqEvent }));
vi.mock('@shared/rabbitmq/events/new-message', () => ({
  constructNewMessageEvent: mocks.constructNewMessageEvent,
}));
vi.mock('@shared/rabbitmq/events/budget-exceeded', () => ({
  constructTokenBudgetExceededEvent: vi.fn(),
}));

import { handleImageGeneration } from './image-generation-service';

const imageModel = {
  id: 'model-id',
  provider: 'bifrost',
  name: 'image-model',
  displayName: 'Image Model',
  description: '',
  priceMetadata: { type: 'image', pricePerImageInCent: 1 },
  createdAt: new Date('2026-01-01'),
  imageGenerationConfig: { aspectRatio: { quadratic: '1024x1024' } },
  modelConfig: null,
  supportedImageFormats: ['png'],
  isNew: false,
  isDeleted: false,
  vendor: null,
  reasoning: null,
} as LlmModel;

const request = {
  prompt: 'Make it blue',
  modelId: imageModel.id,
  userId: 'user-id',
  federalStateId: 'DE-TEST',
  options: { aspectRatio: 'quadratic' },
  conversationId: 'conversation-id',
} as const;

function prepareExistingConversation() {
  mocks.dbGetConversationAndMessages.mockResolvedValue({
    conversation: { id: 'conversation-id', type: 'image-generation' },
    messages: [{ id: 'previous-assistant', role: 'assistant', orderNumber: 2 }],
  });
  mocks.fetchInputImages.mockResolvedValue([]);
  mocks.getUser.mockResolvedValue({ id: 'user-id', federalState: { id: 'DE-TEST' } });
  mocks.userHasCompletedTraining.mockResolvedValue(true);
  mocks.checkProductAccess.mockReturnValue({ hasAccess: true });
  mocks.dbGetFederalStateWithApiKeyIdWithResult.mockResolvedValue([
    null,
    { apiKeyId: 'api-key-id' },
  ]);
  mocks.getAvailableImageModelsForFederalState.mockResolvedValue([imageModel]);
  mocks.dbGetOrCreateConversation.mockResolvedValue({ id: 'conversation-id' });
  mocks.userHasReachedTokenPointsLimit.mockResolvedValue(false);
  mocks.generateImageWithBilling.mockResolvedValue({
    data: [Buffer.from('image').toString('base64')],
    output_format: 'webp',
    priceInCents: 1,
    provider: 'azure',
    modelName: 'real-image-model',
  });
  mocks.getSafetyModel.mockResolvedValue(undefined);
  mocks.dbInsertChatContent
    .mockResolvedValueOnce({ id: 'new-user-message' })
    .mockResolvedValueOnce({ id: 'new-assistant-message' });
  mocks.getReadOnlySignedUrl.mockResolvedValue('https://example.com/generated.webp');
}

describe('handleImageGeneration', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    prepareExistingConversation();
  });

  it('persists a second version and attaches the selected generated image to its prompt', async () => {
    mocks.getSafetyModel.mockResolvedValue({ name: 'safety-model' });

    const result = await handleImageGeneration({
      ...request,
      inputFileIds: ['previous-generated-file'],
    });

    expect(mocks.linkFilesToConversation).toHaveBeenNthCalledWith(1, {
      conversationMessageId: 'new-user-message',
      conversationId: 'conversation-id',
      fileIds: ['previous-generated-file'],
    });
    expect(mocks.generateImageWithBilling).toHaveBeenCalledWith(
      imageModel.id,
      'Make it blue',
      'api-key-id',
      { inputImages: [], size: '1024x1024' },
      'safety-model',
    );
    expect(mocks.uploadFileToS3).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: 'image/webp' }),
    );
    expect(mocks.getReadOnlySignedUrl).toHaveBeenCalledWith({
      key: 'message_attachments/file_generated-file',
      attachment: false,
    });
    // The event should carry the real upstream provider/model reported by generateImageWithBilling,
    // not the configured (always 'bifrost') model's own provider/name.
    expect(mocks.constructNewMessageEvent).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'azure', modelName: 'real-image-model' }),
    );
    expect(mocks.dbInsertChatContent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ orderNumber: 3, role: 'user' }),
    );
    expect(mocks.dbInsertChatContent).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ orderNumber: 4, role: 'assistant' }),
    );
    expect(result).toMatchObject({
      conversationId: 'conversation-id',
      fileId: 'file_generated-file',
      userMessageId: 'new-user-message',
      assistantMessageId: 'new-assistant-message',
    });
  });

  it('removes the generated file when signing its URL fails', async () => {
    mocks.getReadOnlySignedUrl.mockRejectedValueOnce(new Error('Signing failed'));

    await expect(handleImageGeneration(request)).rejects.toThrow('Signing failed');

    expect(mocks.deleteFileFromS3).toHaveBeenCalledWith({
      key: 'message_attachments/file_generated-file',
    });
    expect(mocks.dbDeleteFileAndDetachFromConversation).toHaveBeenCalledWith([
      'file_generated-file',
    ]);
    expect(mocks.dbDetachFilesFromConversationMessages).toHaveBeenCalledWith([
      'new-user-message',
      'new-assistant-message',
    ]);
    expect(mocks.dbDeleteRegeneratedConversationMessage).toHaveBeenCalledWith({
      conversationId: 'conversation-id',
      orderNumber: 2,
    });
  });

  it('records the image cost once even when the upload fails', async () => {
    mocks.uploadFileToS3.mockRejectedValueOnce(new Error('Upload failed'));

    await expect(handleImageGeneration(request)).rejects.toThrow('Upload failed');

    expect(mocks.dbInsertConversationUsage).toHaveBeenCalledExactlyOnceWith({
      conversationId: request.conversationId,
      userId: request.userId,
      modelId: request.modelId,
      completionTokens: 0,
      promptTokens: 0,
      costsInCent: 1,
    });
  });

  it('throws NotFoundError when the model is not available for the federal state', async () => {
    await expect(
      handleImageGeneration({ ...request, modelId: 'unassigned-model-id' }),
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(mocks.generateImageWithBilling).not.toHaveBeenCalled();
  });

  it('throws TokenPointsExceededError when the monthly budget is exhausted', async () => {
    mocks.userHasReachedTokenPointsLimit.mockResolvedValue(true);

    await expect(handleImageGeneration(request)).rejects.toBeInstanceOf(TokenPointsExceededError);

    expect(mocks.generateImageWithBilling).not.toHaveBeenCalled();
  });
});
