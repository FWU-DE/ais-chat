import { toolParameters } from '@ais-chat/ai-core/chat/tool-parameters';
import type { FileModel } from '@shared/db/schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UserAndContext } from '@/auth/types';

const mocks = vi.hoisted(() => ({
  buildWebSearchToolMock: vi.fn(),
  buildWebScraperToolMock: vi.fn(),
  buildRetrieveEntireFileToolMock: vi.fn(),
  buildRetrieveTextChunksToolMock: vi.fn(),
  buildMundoSearchToolMock: vi.fn(),
  buildMathCalculateToolMock: vi.fn(),
  buildJsxgraphToolMock: vi.fn(),
  buildListModelsToolMock: vi.fn(),
  buildGenerateImageToolMock: vi.fn(),
}));

vi.mock('./tools/web-search-tool', () => ({
  buildWebSearchTool: mocks.buildWebSearchToolMock,
  webSearchActivity: { createStep: vi.fn() },
}));

vi.mock('./tools/web-scraper-tool', () => ({
  buildWebScraperTool: mocks.buildWebScraperToolMock,
  webScraperActivity: { createStep: vi.fn() },
}));

vi.mock('./tools/retrieve-entire-file-tool', () => ({
  buildRetrieveEntireFileTool: mocks.buildRetrieveEntireFileToolMock,
  retrieveEntireFileActivity: { createStep: vi.fn() },
}));

vi.mock('./tools/retrieve-text-chunks-tool', () => ({
  buildRetrieveTextChunksTool: mocks.buildRetrieveTextChunksToolMock,
  retrieveTextChunksActivity: { createStep: vi.fn() },
}));

vi.mock('./tools/mundo-search-tool', () => ({
  buildMundoSearchTool: mocks.buildMundoSearchToolMock,
  mundoSearchActivity: { createStep: vi.fn() },
}));

vi.mock('./tools/math-calculate-tool', () => ({
  buildMathCalculateTool: mocks.buildMathCalculateToolMock,
  mathCalculateActivity: { createStep: vi.fn() },
}));

vi.mock('./tools/jsxgraph-tool', () => ({
  buildJsxgraphTool: mocks.buildJsxgraphToolMock,
  createPlotActivity: { createStep: vi.fn() },
}));

vi.mock('./tools/list-models-tool', () => ({
  buildListModelsTool: mocks.buildListModelsToolMock,
  listModelsActivity: { createStep: vi.fn() },
}));

vi.mock('./tools/generate-image-tool', () => ({
  buildGenerateImageTool: mocks.buildGenerateImageToolMock,
  generateImageActivity: { createStep: vi.fn() },
}));

const modelSelection = { modelIds: ['model-1'] as [string, ...string[]], modelName: 'model-1' };

const user = {
  id: 'user-1',
  userRole: 'teacher',
  federalState: {
    id: 'federal-state-1',
    featureToggles: {},
  },
} as UserAndContext;

const relatedFileEntities = [
  {
    id: 'file-1',
    name: 'test.pdf',
    size: 1000,
  },
] as FileModel[];

const createActivity = () => ({ createStep: vi.fn() });

beforeEach(() => {
  vi.clearAllMocks();

  // Default mock implementations - return tool-like objects
  mocks.buildWebSearchToolMock.mockReturnValue({
    definition: {
      name: 'web_search',
      description: 'Search the web',
      parameters: toolParameters({}),
    },
    handler: vi.fn(),
    activity: createActivity(),
  });

  mocks.buildWebScraperToolMock.mockReturnValue({
    definition: {
      name: 'web_scraper',
      description: 'Scrape web pages',
      parameters: toolParameters({}),
    },
    handler: vi.fn(),
    activity: createActivity(),
  });

  mocks.buildRetrieveEntireFileToolMock.mockReturnValue({
    definition: {
      name: 'retrieve_entire_file',
      description: 'Retrieve entire file',
      parameters: toolParameters({}),
    },
    handler: vi.fn(),
    activity: createActivity(),
  });

  mocks.buildRetrieveTextChunksToolMock.mockReturnValue({
    definition: {
      name: 'retrieve_text_chunks',
      description: 'Retrieve text chunks',
      parameters: toolParameters({}),
    },
    handler: vi.fn(),
    activity: createActivity(),
  });

  mocks.buildMundoSearchToolMock.mockReturnValue({
    definition: {
      name: 'mundo_search',
      description: 'Search MUNDO',
      parameters: toolParameters({}),
    },
    handler: vi.fn(),
    activity: createActivity(),
  });

  mocks.buildMathCalculateToolMock.mockReturnValue({
    definition: {
      name: 'math_calculate',
      description: 'Calculate',
      parameters: toolParameters({}),
    },
    handler: vi.fn(),
    activity: createActivity(),
  });

  mocks.buildListModelsToolMock.mockReturnValue({
    definition: {
      name: 'list_models',
      description: 'List models',
      parameters: toolParameters({}),
    },
    handler: vi.fn(),
    activity: createActivity(),
  });

  mocks.buildJsxgraphToolMock.mockReturnValue({
    definition: {
      name: 'create_plot',
      description: 'Create a plot',
      parameters: toolParameters({}),
    },
    handler: vi.fn(),
  });
});

describe('buildTools', () => {
  it('builds toolRegistry with all enabled tools', async () => {
    const { buildTools } = await import('./build-tools');

    const { toolRegistry } = buildTools({
      user: {
        ...user,
        federalState: { ...user.federalState, featureToggles: { isCalculatorEnabled: true } },
      } as UserAndContext,
      conversationId: 'conv-1',
      relatedFileEntities,
      allowWebTools: true,
      modelSelection,
      apiKeyId: 'api-key-1',
    });

    expect(Object.keys(toolRegistry)).toEqual([
      'math_calculate',
      'web_search',
      'web_scraper',
      'mundo_search',
      'retrieve_entire_file',
      'retrieve_text_chunks',
      'generate_document',
      'list_models',
    ]);
  });

  it('returns no calculator tool when disabled', async () => {
    const { buildTools } = await import('./build-tools');
    const { toolRegistry } = buildTools({
      user,
      relatedFileEntities,
      allowWebTools: false,
      modelSelection,
      apiKeyId: 'api-key-1',
    });
    expect(toolRegistry).not.toHaveProperty('math_calculate');
    expect(mocks.buildMathCalculateToolMock).not.toHaveBeenCalled();
  });

  it('skips tools that return null', async () => {
    mocks.buildWebSearchToolMock.mockReturnValue(null);
    mocks.buildWebScraperToolMock.mockReturnValue(null);

    const { buildTools } = await import('./build-tools');

    const { toolRegistry } = buildTools({
      user,
      conversationId: 'conv-1',
      relatedFileEntities,
      allowWebTools: true,
      modelSelection,
      apiKeyId: 'api-key-1',
    });

    expect(Object.keys(toolRegistry)).not.toContain('web_search');
    expect(Object.keys(toolRegistry)).not.toContain('web_scraper');
  });

  it('does not build web tools when allowWebTools is false', async () => {
    const { buildTools } = await import('./build-tools');

    const { toolRegistry } = buildTools({
      user,
      conversationId: 'conv-1',
      relatedFileEntities,
      allowWebTools: false,
      modelSelection,
      apiKeyId: 'api-key-1',
    });

    expect(Object.keys(toolRegistry)).not.toContain('web_search');
    expect(Object.keys(toolRegistry)).not.toContain('web_scraper');
    expect(mocks.buildWebSearchToolMock).not.toHaveBeenCalled();
    expect(mocks.buildWebScraperToolMock).not.toHaveBeenCalled();
  });

  it('does not add create_plot when isJsxGraphEnabled is not set', async () => {
    const { buildTools } = await import('./build-tools');

    const { toolRegistry } = buildTools({
      user,
      relatedFileEntities,
      allowWebTools: false,
      modelSelection,
      apiKeyId: 'api-key-1',
    });

    expect(toolRegistry).not.toHaveProperty('create_plot');
    expect(mocks.buildJsxgraphToolMock).not.toHaveBeenCalled();
  });

  it('adds create_plot with the current model and API key when isJsxGraphEnabled is true', async () => {
    const { buildTools } = await import('./build-tools');

    const { toolRegistry } = buildTools({
      user: {
        ...user,
        federalState: { ...user.federalState, featureToggles: { isJsxGraphEnabled: true } },
      } as UserAndContext,
      relatedFileEntities,
      allowWebTools: false,
      modelSelection,
      apiKeyId: 'api-key-1',
    });

    expect(toolRegistry).toHaveProperty('create_plot');
    expect(mocks.buildJsxgraphToolMock).toHaveBeenCalledWith({
      modelSelection,
      apiKeyId: 'api-key-1',
    });
  });

  it.each([
    ['characterId', { characterId: 'character-1' }],
    ['learningScenarioId', { learningScenarioId: 'learning-scenario-1' }],
  ])('does not add mundo_search and list_models when %s is set', async (_name, ids) => {
    const { buildTools } = await import('./build-tools');

    const { toolRegistry } = buildTools({
      user,
      ...ids,
      relatedFileEntities,
      allowWebTools: false,
      modelSelection,
      apiKeyId: 'api-key-1',
    });

    expect(toolRegistry).not.toHaveProperty('mundo_search');
    expect(toolRegistry).not.toHaveProperty('list_models');
    expect(mocks.buildMundoSearchToolMock).not.toHaveBeenCalled();
    expect(mocks.buildListModelsToolMock).not.toHaveBeenCalled();
  });
});
