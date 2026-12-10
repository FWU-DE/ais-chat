import type { ToolCall } from '@ais-chat/ai-core/chat/types';
import { ForbiddenError, InvalidArgumentError } from '@shared/error';
import { NextResponse } from 'next/server';

import { getGeneratedDocumentData } from '@/app/api/chat/tools/generate-document-tool';

import { generatePdfFromMarkdown, type PdfAssets } from './pdf-service';

export async function createPdfResponse({
  toolCalls,
  toolCallId,
  images,
  plots,
}: PdfAssets & {
  toolCalls: readonly ToolCall[] | undefined;
  toolCallId: string;
}) {
  const document = getGeneratedDocumentData(toolCalls, toolCallId);
  if (document === undefined) {
    throw new ForbiddenError('Document does not belong to this conversation');
  }
  if (document.format !== 'pdf') {
    throw new InvalidArgumentError('Document is not a PDF');
  }

  const pdf = await generatePdfFromMarkdown({
    markdown: document.content,
    title: document.title,
    images,
    plots,
  });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/pdf',
    },
  });
}
