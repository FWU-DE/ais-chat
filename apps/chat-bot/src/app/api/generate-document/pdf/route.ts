import { requiredNonEmptyString } from '@shared/utils/zod';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { getUser } from '@/auth/utils';
import { handleErrorInRoute } from '@/error/handle-error-in-route';

import { getConversationDocument } from '../conversation-document-service';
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
    const document = await getConversationDocument({
      userId: user.id,
      conversationId,
      toolCallId,
    });

    return createPdfResponse(await generatePdfFromMarkdown({ ...document, images, plots }));
  } catch (error) {
    return handleErrorInRoute(error);
  }
}
