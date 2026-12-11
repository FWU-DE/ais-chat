import { dbGetConversationToolCalls } from '@shared/db/functions/chat';
import { getGeneratedDocument } from '@shared/document-generation/generate-document-tool-call-helper';
import {
  generatePdfFromMarkdown,
  pdfAssetsSchema,
} from '@shared/document-generation/pdf/pdf-renderer';
import { requiredNonEmptyString } from '@shared/utils/zod';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { getUser } from '@/auth/utils';
import { handleErrorInRoute } from '@/error/handle-error-in-route';

const conversationPdfRequestSchema = pdfAssetsSchema.extend({
  conversationId: z.uuid(),
  toolCallId: requiredNonEmptyString('toolCallId is required'),
});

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
    const { title, content } = getGeneratedDocument(toolCalls, toolCallId, 'pdf');
    const pdf = await generatePdfFromMarkdown({ markdown: content, title, images, plots });
    return new NextResponse(new Uint8Array(pdf), {
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/pdf' },
    });
  } catch (error) {
    return handleErrorInRoute(error);
  }
}
