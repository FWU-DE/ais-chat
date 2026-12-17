import type { ToolDefinition } from '@ais-chat/ai-core';
import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import { describe, expect, it } from 'vitest';

import { TOOL_NAMES } from '@/types/tool-names';

import { buildGenerateDocumentGuidelines } from '../chat/tools/generate-document-description';
import {
  constructToolGuidelines,
  DOCUMENT_FORMAT_RULE,
  DOCUMENT_RESULT_RULE,
  IMAGE_RESULT_RULE,
} from './system-prompt';

function tool(name: string): ToolDefinition {
  return { name, description: '', parameters: toolParameters({}) };
}

const toolNames = Object.values(TOOL_NAMES);

describe('constructToolGuidelines', () => {
  const baseGuidelines = constructToolGuidelines([]);

  it.each(toolNames)('adds a guideline section when %s is active', (toolName) => {
    expect(constructToolGuidelines([tool(toolName)])).not.toEqual(baseGuidelines);
  });

  it('keeps the format question and the post-generation answer rules in the system prompt', () => {
    const guidelines = constructToolGuidelines([tool(TOOL_NAMES.generateDocument)]);

    expect(guidelines).toContain(DOCUMENT_FORMAT_RULE);
    expect(guidelines).toContain(DOCUMENT_RESULT_RULE);
  });

  it('tells the LLM to show a generated image only when the image tool is active', () => {
    expect(constructToolGuidelines([tool(TOOL_NAMES.generateImage)])).toContain(IMAGE_RESULT_RULE);
    expect(constructToolGuidelines([tool(TOOL_NAMES.generateDocument)])).not.toContain(
      IMAGE_RESULT_RULE,
    );
    expect(baseGuidelines).not.toContain(IMAGE_RESULT_RULE);
    expect(IMAGE_RESULT_RULE).toContain('![<kurze Beschreibung>](attachment://<fileId>)');
    expect(IMAGE_RESULT_RULE).toContain('Zum erneuten Anzeigen rufe kein Tool auf.');
  });

  it('describes formulas and attachment references in the tool guidelines', () => {
    const guidelines = buildGenerateDocumentGuidelines({ includePlots: true });

    expect(guidelines).toContain('![Description](attachment://...)');
    expect(guidelines).toContain('<img src="attachment://..." alt="Description">');
    expect(guidelines).toContain('attachment://<fileId>');
    expect(guidelines).toContain('$...$');
  });

  it('mentions the plot tool in the document guidelines only when plots are enabled', () => {
    expect(buildGenerateDocumentGuidelines({ includePlots: true })).toContain(
      TOOL_NAMES.createPlot,
    );
    expect(buildGenerateDocumentGuidelines({ includePlots: false })).not.toContain(
      TOOL_NAMES.createPlot,
    );
  });
});
