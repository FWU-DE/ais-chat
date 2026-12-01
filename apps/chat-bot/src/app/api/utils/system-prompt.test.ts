import type { ToolDefinition } from '@ais-chat/ai-core';
import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import { describe, expect, it } from 'vitest';

import { TOOL_NAMES } from '@/types/tool-names';

import { GENERATE_DOCUMENT_GUIDELINES } from '../chat/tools/generate-document-description';
import {
  constructToolGuidelines,
  DOCUMENT_FORMAT_RULE,
  DOCUMENT_RESULT_RULE,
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

  it('describes formulas and attachment references in the tool guidelines', () => {
    expect(GENERATE_DOCUMENT_GUIDELINES).toContain('![Beschreibung](attachment://...)');
    expect(GENERATE_DOCUMENT_GUIDELINES).toContain(
      '<img src="attachment://..." alt="Beschreibung">',
    );
    expect(GENERATE_DOCUMENT_GUIDELINES).toContain('$...$');
  });
});
