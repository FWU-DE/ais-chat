import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import type { ToolCall, ToolOutcome } from '@ais-chat/ai-core/chat/types';
import {
  GENERATED_DOCUMENT_FORMATS,
  MAX_FILE_NAME_LENGTH,
} from '@shared/document-generation/constants';
import { createFileName } from '@shared/document-generation/document-file-name';
import {
  generateDocumentArgsSchema,
  MAX_DOCUMENT_CONTENT_LENGTH,
  parseGenerateDocumentArguments,
} from '@shared/document-generation/generate-document-tool-call-helper';

import { TOOL_NAMES } from '@/types/tool-names';

import { buildGenerateDocumentGuidelines } from './generate-document-description';
import { parseGenericPersistedToolResult } from './parse-persisted-tool-result';
import type { ToolActivity, ToolDefinition, ToolRegistration } from './types';

const FALLBACK_FILE_NAME = 'Dokument';

// FORMAT_GUIDELINES in the system prompt ask for horizontal rules, which contradicts this for pdf.
// Placed at the start of the description and the content parameter, otherwise models follow the
// system prompt
export const NO_HORIZONTAL_RULES_IN_PDF =
  'Never use horizontal rules (---) in the content of a pdf, even though other answers use them.';

export type GenerateDocumentToolResult = {
  status: 'created';
  fileName: string;
};

export const generateDocumentActivity: ToolActivity<GenerateDocumentToolResult> = {
  createStep: (toolCall: ToolCall) => {
    const document = parseGenerateDocumentArguments(toolCall.arguments);
    if (document === undefined) {
      return { kind: 'tool', id: toolCall.id, tool: TOOL_NAMES.generateDocument };
    }

    const { format, title, content } = document;
    return {
      kind: 'tool',
      id: toolCall.id,
      tool: TOOL_NAMES.generateDocument,
      document: { title, format, content },
    };
  },
  // `detail` is also the download name of the generated file.
  applyResult: (step, result) =>
    step.document === undefined ? step : { ...step, detail: result.fileName },
  parsePersistedResult: (raw) => parseGenericPersistedToolResult<GenerateDocumentToolResult>(raw),
};

export function buildGenerateDocumentTool({
  includePlots,
}: {
  includePlots: boolean;
}): ToolRegistration<GenerateDocumentToolResult> {
  const definition: ToolDefinition = {
    name: TOOL_NAMES.generateDocument,
    description: `Creates a downloadable ${GENERATED_DOCUMENT_FORMATS.join(', ')} file from Markdown or a complete HTML document. Supports tables, LaTeX formulas, uploaded images${includePlots ? ' and jsxgraph-json plots' : ''}. ${NO_HORIZONTAL_RULES_IN_PDF}\n\n${buildGenerateDocumentGuidelines({ includePlots })}`,
    parameters: toolParameters({
      format: {
        type: 'string',
        enum: [...GENERATED_DOCUMENT_FORMATS],
        description: 'The file format the user asked for',
      },
      title: {
        type: 'string',
        description: 'A meaningful title; it becomes the file name.',
        minLength: 1,
        maxLength: MAX_FILE_NAME_LENGTH,
      },
      content: {
        type: 'string',
        description:
          'The complete document: Markdown for docx, pdf and pptx, or a complete HTML document (starting with <!doctype html>, including an <html> root element) for html. See the tool description for format-specific rules.',
        minLength: 1,
        maxLength: MAX_DOCUMENT_CONTENT_LENGTH,
      },
    }),
  };

  const handler = async (
    args: Record<string, unknown>,
  ): ToolOutcome<GenerateDocumentToolResult> => {
    const parsed = generateDocumentArgsSchema.safeParse(args);
    if (!parsed.success) {
      const problems = parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ');
      return { error: `Invalid arguments (${problems}).` };
    }

    const { format, title } = parsed.data;
    return {
      status: 'created',
      fileName: createFileName({
        title,
        extension: `.${format}`,
        fallbackName: FALLBACK_FILE_NAME,
      }),
    };
  };

  return {
    definition,
    handler,
    activity: generateDocumentActivity,
  };
}
