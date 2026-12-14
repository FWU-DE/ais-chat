import type { ModelSelection } from '@ais-chat/ai-core';
import { checkTextInputSafety } from '@ais-chat/ai-core/chat/safety';
import type { LlmModel } from '@ais-chat/api-database';

import type { ChatMessage } from '@/types/chat';
import { isImageFile } from '@/utils/files/generic';

import { createImageAttachmentsForConversation } from '../file-operations/preprocess-image';
import {
  convertToAiCoreMessages,
  determineImageAttachmentTypeForModel,
  enrichMessagesWithImageData,
  type FileWithConversationMessageId,
} from './utils';

export async function prepareAgentMessages({
  messages,
  relatedFileEntities,
  includeEarlierImageIds = false,
  model,
  modelSelection,
  safetyModelName,
  apiKeyId,
}: {
  messages: ChatMessage[];
  relatedFileEntities: FileWithConversationMessageId[];
  includeEarlierImageIds?: boolean;
  model: LlmModel;
  modelSelection: ModelSelection;
  safetyModelName?: string;
  apiKeyId: string;
}): Promise<ChatMessage[]> {
  const supportsImages = (model.supportedImageFormats?.length ?? 0) > 0;
  const attachmentType = determineImageAttachmentTypeForModel(model);
  const messageRoles = new Map(messages.map(({ id, role }) => [id, role]));
  const userUploads: FileWithConversationMessageId[] = [];
  const earlierImageIds: string[] = [];
  for (const file of relatedFileEntities) {
    if (!file.conversationMessageId) continue;
    const role = messageRoles.get(file.conversationMessageId);
    if (role === 'user') userUploads.push(file);
    if (includeEarlierImageIds && role === undefined && isImageFile(file.name)) {
      earlierImageIds.push(file.id);
    }
  }

  // Only fetch uploads for user messages still in context. Edits load the original by ID.
  const images = supportsImages
    ? await createImageAttachmentsForConversation(userUploads, attachmentType)
    : [];
  let messagesWithImages = enrichMessagesWithImageData(
    messages,
    images,
    supportsImages,
    attachmentType,
  );

  // Keep images from trimmed turns available for edits without changing the cached tool definition.
  const latest = messagesWithImages.at(-1);
  if (latest?.role === 'user' && earlierImageIds.length > 0) {
    messagesWithImages = messagesWithImages.with(-1, {
      ...latest,
      content: `${latest.content}\n\nEarlier image file IDs: ${earlierImageIds.join(', ')}`,
    });
  }

  await checkTextInputSafety({
    modelSelection,
    safetyModelName,
    messages: convertToAiCoreMessages('', messagesWithImages),
    apiKeyId,
  });

  return messagesWithImages;
}
