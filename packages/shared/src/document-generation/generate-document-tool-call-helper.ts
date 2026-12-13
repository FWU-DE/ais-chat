import type { ToolCall } from '@ais-chat/ai-core/chat/types';
import { ForbiddenError, InvalidArgumentError } from '@shared/error';
import { z } from 'zod';

import {
  GENERATED_DOCUMENT_FORMATS,
  type GeneratedDocumentFormat,
  MAX_FILE_NAME_LENGTH,
} from './constants';

export const GENERATE_DOCUMENT_TOOL_NAME = 'generate_document';
export const MAX_DOCUMENT_CONTENT_LENGTH = 100_000;

const COMPLETE_HTML_DOCUMENT_PATTERN =
  /^\s*<!doctype\s+html\b[\s\S]*<html[\s>][\s\S]*<\/html>\s*$/i;

export const generateDocumentArgsSchema = z
  .object({
    format: z.enum(GENERATED_DOCUMENT_FORMATS),
    title: z.string().trim().min(1).max(MAX_FILE_NAME_LENGTH),
    content: z.string().trim().min(1).max(MAX_DOCUMENT_CONTENT_LENGTH),
  })
  .superRefine(({ format, content }, context) => {
    if (format === 'html' && !COMPLETE_HTML_DOCUMENT_PATTERN.test(content)) {
      context.addIssue({
        code: 'custom',
        path: ['content'],
        message: 'HTML content must be a complete document starting with <!doctype html>.',
      });
    }
  });

export type GenerateDocumentArgs = z.infer<typeof generateDocumentArgsSchema>;

export function parseGenerateDocumentArguments(
  rawArguments: string | undefined,
): GenerateDocumentArgs | undefined {
  if (rawArguments === undefined || rawArguments.trim().length === 0) {
    return undefined;
  }
  let json: unknown;
  try {
    json = JSON.parse(rawArguments);
  } catch {
    return undefined;
  }
  const parsed = generateDocumentArgsSchema.safeParse(json);
  return parsed.success ? parsed.data : undefined;
}

// Finds the stored generate_document call by id, so a document can only be rendered from its own conversation.
function getGeneratedDocumentData(toolCalls: readonly ToolCall[] | undefined, toolCallId: string) {
  const toolCall = toolCalls?.find(
    (call) => call.id === toolCallId && call.name === GENERATE_DOCUMENT_TOOL_NAME,
  );
  return toolCall === undefined ? undefined : parseGenerateDocumentArguments(toolCall.arguments);
}

export function getGeneratedDocument(
  toolCalls: readonly ToolCall[] | undefined,
  toolCallId: string,
  format: GeneratedDocumentFormat,
) {
  const document = getGeneratedDocumentData(toolCalls, toolCallId);
  if (document === undefined) {
    throw new ForbiddenError('Document does not belong to this conversation');
  }
  if (document.format !== format) {
    throw new InvalidArgumentError(`Document is not a ${format.toUpperCase()}`);
  }
  return { title: document.title, content: document.content };
}
