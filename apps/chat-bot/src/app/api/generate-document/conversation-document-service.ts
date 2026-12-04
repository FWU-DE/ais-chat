import { dbGetConversationAndMessages } from '@shared/db/functions/chat';
import { ForbiddenError } from '@shared/error';

import { findGeneratedDocument } from './find-generated-document';

// The document is read from the stored generate_document call of the user's own conversation
// instead of trusting content sent by the client.
export async function getConversationDocument({
  userId,
  conversationId,
  toolCallId,
}: {
  userId: string;
  conversationId: string;
  toolCallId: string;
}): Promise<{ markdown: string; title: string }> {
  const conversation = await dbGetConversationAndMessages({ conversationId, userId });
  const document =
    conversation === undefined
      ? undefined
      : findGeneratedDocument(conversation.messages, toolCallId);

  if (document === undefined) {
    throw new ForbiddenError('Document does not belong to this conversation');
  }
  return document;
}
