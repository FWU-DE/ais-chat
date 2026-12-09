import {
  dbGetSharedChatConversation,
  dbGetSharedChatConversationToolCalls,
} from '@shared/db/functions/shared-chat-conversation';
import { ForbiddenError } from '@shared/error';
import { verify } from '@shared/shared-chat';
import { requiredNonEmptyString } from '@shared/utils/zod';
import { NextResponse } from 'next/server';

import { createPdfResponse } from '@/app/api/generate-document/pdf/pdf-response';
import { pdfAssetsSchema } from '@/app/api/generate-document/pdf/pdf-service';
import { getSharedChatEntity } from '@/app/api/shared-chat/shared-chat-get-entity';
import { sharedChatCommonRequestSchema } from '@/app/api/shared-chat/shared-chat-request-schemas';
import { handleErrorInRoute } from '@/error/handle-error-in-route';

const sharedChatPdfRequestSchema = sharedChatCommonRequestSchema
  .extend({ toolCallId: requiredNonEmptyString('toolCallId is required') })
  .extend(pdfAssetsSchema.shape);

export async function POST(request: Request) {
  try {
    const parsed = sharedChatPdfRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request parameters' }, { status: 400 });
    }

    const { inviteCode, entityType, entityId, sharedSessionId, toolCallId, images, plots } =
      parsed.data;
    const entity = await getSharedChatEntity({ inviteCode, entityType, entityId });
    verify.sharedChatIsNotDeleted(entity);
    verify.sharedChatIsNotSuspended(entity);

    // The caller is anonymous, so the document comes from the stored call of this shared chat
    // session, not from the client.
    const conversation = await dbGetSharedChatConversation({
      conversationId: sharedSessionId,
      inviteCode,
      entityType,
      entityId,
    });
    if (conversation === undefined) {
      throw new ForbiddenError('Session does not belong to this shared chat');
    }
    const toolCalls = await dbGetSharedChatConversationToolCalls({
      conversationId: conversation.id,
      toolCallId,
    });

    return await createPdfResponse({ toolCalls, toolCallId, images, plots });
  } catch (error) {
    return handleErrorInRoute(error);
  }
}
