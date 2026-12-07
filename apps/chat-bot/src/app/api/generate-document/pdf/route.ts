import { dbGetConversationToolCalls } from '@shared/db/functions/chat';
import { ForbiddenError } from '@shared/error';
import { requiredNonEmptyString } from '@shared/utils/zod';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { getGeneratedDocumentData } from '@/app/api/chat/tools/generate-document-tool';
import { getUser } from '@/auth/utils';
import { handleErrorInRoute } from '@/error/handle-error-in-route';

import { createPdfResponse } from './pdf-response';
import { generatePdfFromMarkdown, pdfRequestSchema } from './pdf-service';

const conversationPdfRequestSchema = z
  .object({
    conversationId: z.uuid(),
    toolCallId: requiredNonEmptyString('toolCallId is required'),
  })
  .extend(pdfRequestSchema.pick({ images: true, plots: true }).shape);

export async function POST(request: Request) {
  try {
    const user = await getUser();
    const parsed = conversationPdfRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request parameters' }, { status: 400 });
    }

    const { conversationId, toolCallId, images, plots } = parsed.data;
    // The document comes from the stored call of the user's own conversation, not from the client.
    const toolCalls = await dbGetConversationToolCalls({
      conversationId,
      userId: user.id,
      toolCallId,
    });
    const document = getGeneratedDocumentData(toolCalls, toolCallId);
    if (document === undefined) {
      throw new ForbiddenError('Document does not belong to this conversation');
    }

    return createPdfResponse(
      await generatePdfFromMarkdown({
        markdown: document.content,
        title: document.title,
        images,
        plots,
      }),
    );
  } catch (error) {
    return handleErrorInRoute(error);
  }
}
