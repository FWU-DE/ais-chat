import { dbGetFilesInIds } from '@shared/db/functions/files';
import { dbGetSharedChatConversation } from '@shared/db/functions/shared-chat-conversation';
import { ForbiddenError, NotFoundError } from '@shared/error';
import { verify } from '@shared/shared-chat';

import { verifySharedChatFileAccess } from './shared-chat-file-service';
import { getSharedChatEntity } from './shared-chat-get-entity';

export async function verifySharedChatImageAccess({
  inviteCode,
  entityType,
  entityId,
  fileId,
  sharedSessionId,
  allowExport = false,
}: {
  inviteCode: string;
  entityType: 'character' | 'learningScenario';
  entityId: string;
  fileId: string;
  sharedSessionId: string;
  allowExport?: boolean;
}): Promise<void> {
  if (sharedSessionId.trim() === '') {
    throw new ForbiddenError('Not authorized to access this file');
  }

  const share = { inviteCode, entityType, entityId };
  const entity = await getSharedChatEntity(share);

  if (allowExport) {
    // User should still be able to access files even if the chat has ended, as long as it is not deleted or suspended
    verify.sharedChatIsNotDeleted(entity);
    verify.sharedChatIsNotSuspended(entity);
  } else {
    verify.sharedChatEntityIsAccessible(entity);
  }

  const conversation = await dbGetSharedChatConversation({
    ...share,
    conversationId: sharedSessionId,
  });
  if (conversation === undefined) {
    throw new ForbiddenError('Session does not belong to this shared chat');
  }

  const files = await dbGetFilesInIds([fileId]);
  if (files.length === 0) {
    throw new NotFoundError('File not found');
  }

  await verifySharedChatFileAccess(files, conversation.id);
}
