import { dbGetFilesInIds } from '@shared/db/functions/files';
import { dbGetMappedSharedChatFileIds } from '@shared/db/functions/shared-chat-conversation';
import { FileModel } from '@shared/db/schema';
import { ForbiddenError } from '@shared/error';
import { SharedSessionId, verify } from '@shared/shared-chat';

type SharedRelatedFile = FileModel & { conversationMessageId?: string };

export async function verifySharedChatFileAccess(
  files: FileModel[],
  conversationId: SharedSessionId,
) {
  verify.filesDoNotBelongToAnyUser(files);
  const fileIds = files.map((file) => file.id);
  const mappings = await dbGetMappedSharedChatFileIds({ conversationId, fileIds });
  const mappedHere = new Set(mappings.map(({ fileId }) => fileId));
  if (fileIds.some((id) => !mappedHere.has(id))) {
    throw new ForbiddenError('Not authorized to access this file');
  }
}

/**
 * Combines entity-related files with files uploaded for the current shared chat turn.
 * Uploaded files are associated with the most recent user message so downstream
 * image attachment enrichment can attach them to the right message.
 */
export async function combineSharedRelatedFiles({
  relatedFileEntities,
  fileIds,
  sharedSessionId,
  userMessageId,
}: {
  relatedFileEntities: FileModel[];
  fileIds?: string[];
  sharedSessionId?: SharedSessionId;
  userMessageId?: string;
}): Promise<SharedRelatedFile[]> {
  if (fileIds === undefined || fileIds.length === 0) {
    return relatedFileEntities;
  }

  verify.sharedSessionIdIsNotEmpty(sharedSessionId);

  const uploadedFiles = await dbGetFilesInIds(fileIds);
  await verifySharedChatFileAccess(uploadedFiles, sharedSessionId);

  const uploadedFilesWithMessageId: SharedRelatedFile[] = uploadedFiles.map((file) => ({
    ...file,
    conversationMessageId: userMessageId,
  }));

  return [...relatedFileEntities, ...uploadedFilesWithMessageId];
}
