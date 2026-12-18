import { dbGetFilesInIds } from '@shared/db/functions/files';
import { dbGetMappedSharedChatFileIds } from '@shared/db/functions/shared-chat-conversation';
import type { FileModel } from '@shared/db/schema';
import { ForbiddenError } from '@shared/error';
import { SharedSessionId, verify } from '@shared/shared-chat';

import type { FileWithConversationMessageId } from '../chat/utils';

export async function verifySharedChatFileAccess(
  files: FileModel[],
  conversationId: SharedSessionId,
) {
  verify.filesDoNotBelongToAnyUser(files);
  const fileIds = files.map((file) => file.id);
  const mappings = await dbGetMappedSharedChatFileIds({ conversationId, fileIds });
  const messageByFileId = new Map(mappings.map(({ fileId, messageId }) => [fileId, messageId]));
  if (fileIds.some((id) => !messageByFileId.has(id))) {
    throw new ForbiddenError('Not authorized to access this file');
  }
  return messageByFileId;
}

/** Keep uploads and generated images on their original messages. Entity files stay separate. */
export async function combineSharedRelatedFiles({
  relatedFileEntities,
  fileIds,
  sharedSessionId,
}: {
  relatedFileEntities: FileModel[];
  fileIds?: string[];
  sharedSessionId?: SharedSessionId;
}): Promise<FileWithConversationMessageId[]> {
  if (fileIds === undefined || fileIds.length === 0) {
    return relatedFileEntities;
  }

  verify.sharedSessionIdIsNotEmpty(sharedSessionId);

  const files = await dbGetFilesInIds(fileIds);
  const messageByFileId = await verifySharedChatFileAccess(files, sharedSessionId);
  const attachedFiles = files.flatMap((file) => {
    const conversationMessageId = messageByFileId.get(file.id);
    return conversationMessageId ? [{ ...file, conversationMessageId }] : [];
  });

  return [...relatedFileEntities, ...attachedFiles];
}
