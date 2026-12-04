import { z } from 'zod';

import { generateDocumentArgsSchema } from '@/app/api/chat/tools/generate-document-tool';
import { TOOL_NAMES } from '@/types/tool-names';
import { parseJsonRecord } from '@/utils/chat/tool-result-parsing';

const createdToolResultSchema = z.object({ status: z.literal('created') });

type StoredMessage = {
  role: string;
  content: string;
  toolCalls?: { id: string; name: string; arguments: string }[] | null;
  toolCallId?: string | null;
};

// Only a generate_document call with a successful tool result counts, so the client cannot request
// documents from failed or foreign calls.
export function findGeneratedDocument(
  messages: readonly StoredMessage[],
  toolCallId: string,
): { markdown: string; title: string } | undefined {
  const hasSucceeded = messages.some(
    (message) =>
      message.role === 'tool' &&
      message.toolCallId === toolCallId &&
      createdToolResultSchema.safeParse(parseJsonRecord(message.content)).success,
  );
  if (!hasSucceeded) {
    return undefined;
  }

  const toolCall = messages
    .filter((message) => message.role === 'assistant')
    .flatMap((message) => message.toolCalls ?? [])
    .find((call) => call.id === toolCallId && call.name === TOOL_NAMES.generateDocument);
  if (toolCall === undefined) {
    return undefined;
  }

  const parsed = generateDocumentArgsSchema.safeParse(parseJsonRecord(toolCall.arguments));
  return parsed.success ? { markdown: parsed.data.content, title: parsed.data.title } : undefined;
}
