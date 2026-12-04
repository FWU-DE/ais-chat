import {
  dbGetSharedChatConversation,
  dbGetSharedChatConversationMessages,
} from '@shared/db/functions/shared-chat-conversation';
import { ForbiddenError } from '@shared/error';
import { verify } from '@shared/shared-chat';

import { findGeneratedDocument } from '@/app/api/generate-document/find-generated-document';

import { getSharedChatEntity } from './shared-chat-get-entity';

// The caller is anonymous, so the document is read from the successful generate_document call
// stored in this conversation instead of trusting content sent by the client.
export async function getSharedChatDocument({
  inviteCode,
  entityType,
  entityId,
  sharedSessionId,
  toolCallId,
}: {
  inviteCode: string;
  entityType: 'character' | 'learningScenario';
  entityId: string;
  sharedSessionId: string;
  toolCallId: string;
}): Promise<{ markdown: string; title: string }> {
  const entity = await getSharedChatEntity({ inviteCode, entityType, entityId });
  verify.sharedChatIsNotDeleted(entity);
  verify.sharedChatIsNotSuspended(entity);

  const conversation = await dbGetSharedChatConversation({
    conversationId: sharedSessionId,
    inviteCode,
    entityType,
    entityId,
  });
  const messages =
    conversation === undefined ? [] : await dbGetSharedChatConversationMessages(conversation.id);
  const document = findGeneratedDocument(messages, toolCallId);

  if (document === undefined) {
    throw new ForbiddenError('Document does not belong to this shared chat');
  }

  return document;
}
