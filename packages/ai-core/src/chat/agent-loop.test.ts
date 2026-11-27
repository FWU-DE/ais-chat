import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MAX_AGENTIC_ITERATIONS, runAgentLoop } from './agent-loop';
import { toolParameters } from './tool-parameters';
import type { Message, ModelUsage, StreamEvent, TokenUsage } from './types';

// Mock the generateAgenticStreamWithBilling import
const mockGenerateAgenticStreamWithBilling = vi.fn();

vi.mock('./agentic-stream', () => ({
  generateAgenticStreamWithBilling: (...args: unknown[]) =>
    mockGenerateAgenticStreamWithBilling(...args),
}));

// Mock Sentry to verify spans are created
const mockStartSpan = vi.fn((options, callback) =>
  callback({ setAttribute: vi.fn(), setStatus: vi.fn() }),
);

vi.mock('@sentry/core', () => ({
  startSpan: (options: unknown, callback: unknown) => mockStartSpan(options, callback),
}));

describe('agent-loop', () => {
  const usage: TokenUsage = {
    promptTokens: 10,
    completionTokens: 20,
    totalTokens: 30,
  };

  // Lets the fire-and-forget loop settle so "callback was never called" assertions are reliable.
  const flushAsync = () => new Promise((resolve) => setTimeout(resolve, 10));

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('inserts double newlines between iterations when both produce text', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    const onTextChunk = vi.fn();
    const onComplete = vi.fn();
    const onError = vi.fn();

    // Iteration 1: produces text "Hello world." then a tool call
    // Iteration 2: produces text "More info." with no tool calls
    let callCount = 0;
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        // First iteration
        yield { type: 'text', delta: 'Hello ' } satisfies StreamEvent;
        yield { type: 'text', delta: 'world.' } satisfies StreamEvent;
        yield {
          type: 'tool_call',
          call: {
            id: 'call_123',
            name: 'test_tool',
            arguments: '{}',
          },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else {
        // Second iteration
        yield { type: 'text', delta: 'More ' } satisfies StreamEvent;
        yield { type: 'text', delta: 'info.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      }
    });

    const toolRegistry = {
      test_tool: {
        definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
        handler: async () => ({ value: 'tool result' }),
      },
    };
    const onToolResult = vi.fn();

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      toolRegistry,
      agentName: 'Test Agent',
      onTextChunk,
      onToolResult,
      onComplete,
      onError,
    });

    // Wait for async completion
    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(onError).not.toHaveBeenCalled();

    // Verify onTextChunk received the separator
    const allChunks = onTextChunk.mock.calls.map((call) => call[0]).join('');
    expect(allChunks).toBe('Hello world.\n\nMore info.');

    // Each message keeps only its own text, the final assistant message comes last
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        agentLoopMessages: [
          expect.objectContaining({ role: 'assistant', content: 'Hello world.' }),
          expect.objectContaining({
            role: 'tool',
            content: '{"value":"tool result"}',
            toolCallId: 'call_123',
          }),
          { role: 'assistant', content: 'More info.' },
        ],
      }),
    );
    expect(onToolResult).toHaveBeenCalledWith({
      toolCallId: 'call_123',
      name: 'test_tool',
      result: { value: 'tool result' },
    });
  });

  it('calls onError with EmptyResponseError when the model produces no text', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    const onTextChunk = vi.fn();
    const onComplete = vi.fn();
    const onError = vi.fn();

    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      yield { type: 'finish', usage } satisfies StreamEvent;
    });

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      agentName: 'Test Agent',
      onTextChunk,
      onComplete,
      onError,
    });

    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalled();
    });

    expect(onComplete).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'EmptyResponseError' }),
      expect.objectContaining({ modelUsages: [] }),
    );
  });

  it('converts tool result serialization failures into tool errors', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    const onComplete = vi.fn();
    const onError = vi.fn();
    const cyclicResult: Record<string, unknown> = {};
    cyclicResult.self = cyclicResult;
    let callCount = 0;

    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        yield {
          type: 'tool_call',
          call: { id: 'call_cyclic', name: 'cyclic_tool', arguments: '{}' },
        } satisfies StreamEvent;
      } else {
        yield { type: 'text', delta: 'Recovered.' } satisfies StreamEvent;
      }
      yield { type: 'finish', usage } satisfies StreamEvent;
    });

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      toolRegistry: {
        cyclic_tool: {
          definition: { name: 'cyclic_tool', description: 'Test', parameters: toolParameters({}) },
          handler: async () => cyclicResult,
        },
      },
      agentName: 'Test Agent',
      onTextChunk: vi.fn(),
      onComplete,
      onError,
    });

    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(onError).not.toHaveBeenCalled();
    expect(onComplete.mock.calls[0]?.[0].agentLoopMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: 'tool',
          content: expect.stringContaining('Converting circular structure to JSON'),
        }),
      ]),
    );
  });

  it('does not insert separator on first iteration', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    const onTextChunk = vi.fn();
    const onComplete = vi.fn();
    const onError = vi.fn();

    // Single iteration with no tool calls
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      yield { type: 'text', delta: 'Single response.' } satisfies StreamEvent;
      yield { type: 'finish', usage } satisfies StreamEvent;
    });

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      agentName: 'Test Agent',
      onTextChunk,
      onComplete,
      onError,
    });

    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(onError).not.toHaveBeenCalled();

    const allChunks = onTextChunk.mock.calls.map((call) => call[0]).join('');
    expect(allChunks).toBe('Single response.');

    expect(onComplete.mock.calls[0]?.[0].agentLoopMessages.at(-1)).toEqual({
      role: 'assistant',
      content: 'Single response.',
    });
  });

  it('forwards each text delta before the provider stream completes', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    let streamCompleted = false;
    const onTextChunk = vi.fn(() => {
      expect(streamCompleted).toBe(false);
    });
    const onComplete = vi.fn();
    const onError = vi.fn();

    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      yield { type: 'text', delta: 'First chunk.' } satisfies StreamEvent;
      yield { type: 'text', delta: 'Second chunk.' } satisfies StreamEvent;
      streamCompleted = true;
      yield { type: 'finish', usage } satisfies StreamEvent;
    });

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      agentName: 'Test Agent',
      onTextChunk,
      onComplete,
      onError,
    });

    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(onError).not.toHaveBeenCalled();
    expect(onTextChunk).toHaveBeenNthCalledWith(1, 'First chunk.');
    expect(onTextChunk).toHaveBeenNthCalledWith(2, 'Second chunk.');
  });

  it('does not insert separator when first iteration produces no text (tool-only)', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    const onTextChunk = vi.fn();
    const onComplete = vi.fn();
    const onError = vi.fn();

    // Iteration 1: tool call only, no text
    // Iteration 2: produces text
    let callCount = 0;
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        yield {
          type: 'tool_call',
          call: {
            id: 'call_123',
            name: 'test_tool',
            arguments: '{}',
          },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else {
        yield { type: 'text', delta: 'Result after tool.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      }
    });

    const toolRegistry = {
      test_tool: {
        definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
        handler: async () => ({ value: 'tool result' }),
      },
    };

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      toolRegistry,
      agentName: 'Test Agent',
      onTextChunk,
      onComplete,
      onError,
    });

    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(onError).not.toHaveBeenCalled();

    const allChunks = onTextChunk.mock.calls.map((call) => call[0]).join('');
    expect(allChunks).toBe('Result after tool.');

    expect(onComplete.mock.calls[0]?.[0].agentLoopMessages.at(-1)).toEqual({
      role: 'assistant',
      content: 'Result after tool.',
    });
  });

  it('does not double-space when model already ends with double newlines', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    const onTextChunk = vi.fn();
    const onComplete = vi.fn();
    const onError = vi.fn();

    // Iteration 1: produces text ending with \n\n, then a tool call
    // Iteration 2: produces text
    let callCount = 0;
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        yield { type: 'text', delta: 'First response.\n\n' } satisfies StreamEvent;
        yield {
          type: 'tool_call',
          call: {
            id: 'call_123',
            name: 'test_tool',
            arguments: '{}',
          },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else {
        yield { type: 'text', delta: 'Second response.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      }
    });

    const toolRegistry = {
      test_tool: {
        definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
        handler: async () => ({ value: 'tool result' }),
      },
    };

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      toolRegistry,
      agentName: 'Test Agent',
      onTextChunk,
      onComplete,
      onError,
    });

    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(onError).not.toHaveBeenCalled();

    const allChunks = onTextChunk.mock.calls.map((call) => call[0]).join('');
    // Should NOT have quadruple newlines
    expect(allChunks).toBe('First response.\n\nSecond response.');

    expect(onComplete.mock.calls[0]?.[0].agentLoopMessages.at(-1)).toEqual({
      role: 'assistant',
      content: 'Second response.',
    });
  });

  it('inserts separators between all three iterations when all produce text', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    const onTextChunk = vi.fn();
    const onComplete = vi.fn();
    const onError = vi.fn();

    // Three iterations, each producing text and a tool call (except the last)
    let callCount = 0;
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        yield { type: 'text', delta: 'First.' } satisfies StreamEvent;
        yield {
          type: 'tool_call',
          call: { id: 'call_1', name: 'test_tool', arguments: '{}' },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else if (callCount === 2) {
        yield { type: 'text', delta: 'Second.' } satisfies StreamEvent;
        yield {
          type: 'tool_call',
          call: { id: 'call_2', name: 'test_tool', arguments: '{}' },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else {
        yield { type: 'text', delta: 'Third.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      }
    });

    const toolRegistry = {
      test_tool: {
        definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
        handler: async () => ({ value: 'tool result' }),
      },
    };

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      toolRegistry,
      agentName: 'Test Agent',
      onTextChunk,
      onComplete,
      onError,
    });

    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(onError).not.toHaveBeenCalled();

    const allChunks = onTextChunk.mock.calls.map((call) => call[0]).join('');
    expect(allChunks).toBe('First.\n\nSecond.\n\nThird.');

    expect(onComplete.mock.calls[0]?.[0].agentLoopMessages.at(-1)).toEqual({
      role: 'assistant',
      content: 'Third.',
    });
  });

  it('unwraps arguments the model sent as typed objects before running the tool', async () => {
    const onComplete = vi.fn();
    const handler = vi.fn(async () => ({ value: 'ok' }));

    let callCount = 0;
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        yield {
          type: 'tool_call',
          call: {
            id: 'call_1',
            name: 'test_tool',
            arguments: '{"input": {"type": "string", "value": "value"}}',
          },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else {
        yield { type: 'text', delta: 'Done.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      }
    });

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages: [{ role: 'user', content: 'Test query' }],
      toolRegistry: {
        test_tool: {
          definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
          handler,
        },
      },
      agentName: 'Test Agent',
      onTextChunk: vi.fn(),
      onComplete,
      onError: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(handler).toHaveBeenCalledWith({ input: 'value' }, expect.anything());
    expect(onComplete.mock.calls[0]?.[0].agentLoopMessages[0]?.toolCalls?.[0]?.arguments).toBe(
      '{"input":"value"}',
    );
  });

  it('runs a tool called with an empty arguments string', async () => {
    const onComplete = vi.fn();
    const onError = vi.fn();
    const handler = vi.fn(async () => ({ value: 'ok' }));

    let callCount = 0;
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        yield {
          type: 'tool_call',
          call: { id: 'call_1', name: 'test_tool', arguments: '' },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else {
        yield { type: 'text', delta: 'Done.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      }
    });

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages: [{ role: 'user', content: 'Test query' }],
      toolRegistry: {
        test_tool: {
          definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
          handler,
        },
      },
      agentName: 'Test Agent',
      onTextChunk: vi.fn(),
      onComplete,
      onError,
    });

    await vi.waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });

    expect(onError).not.toHaveBeenCalled();
    expect(handler).toHaveBeenCalledWith({}, expect.anything());
    const toolMessage = onComplete.mock.calls[0]?.[0].agentLoopMessages[1];
    expect(toolMessage?.content).toBe('{"value":"ok"}');
  });

  it('returns error responses for over-budget tool calls', async () => {
    const messages: Message[] = [{ role: 'user', content: 'Test query' }];
    const onTextChunk = vi.fn();
    const onComplete = vi.fn();
    const onError = vi.fn();

    // Iteration 1: Emit 10 tool calls (exceeds MAX_TOOL_CALLS_PER_ITERATION = 8)
    // Iteration 2: Return final text with no more tool calls
    let callCount = 0;
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        yield { type: 'text', delta: 'Response text.' } satisfies StreamEvent;
        for (let toolIndex = 1; toolIndex <= 10; toolIndex++) {
          yield {
            type: 'tool_call',
            call: { id: `call_${toolIndex}`, name: `tool${toolIndex}`, arguments: '{}' },
          } satisfies StreamEvent;
        }
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else {
        yield { type: 'text', delta: 'Final answer.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      }
    });

    const toolRegistry = Object.fromEntries(
      Array.from({ length: 10 }, (_, index) => {
        const toolNumber = index + 1;
        return [
          `tool${toolNumber}`,
          {
            definition: {
              name: `tool${toolNumber}`,
              description: '',
              parameters: toolParameters({}),
            },
            handler: async () => ({ value: `result${toolNumber}` }),
          },
        ];
      }),
    );

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages,
      toolRegistry,
      agentName: 'Test Agent',
      onTextChunk,
      onComplete,
      onError,
    });

    await expect.poll(() => onComplete).toHaveBeenCalled();

    expect(onError).not.toHaveBeenCalled();

    // Verify onComplete received agentLoopMessages with tool results
    const agentLoopMessages = onComplete.mock.calls[0]?.[0].agentLoopMessages;

    // Find the first assistant message with tool calls (iteration 1)
    const firstAssistant = agentLoopMessages.find((msg: Message) => msg.role === 'assistant');
    expect(firstAssistant).toBeDefined();
    expect(firstAssistant.toolCalls).toHaveLength(10);

    // Find tool result messages after the first assistant message
    const firstAssistantIndex = agentLoopMessages.indexOf(firstAssistant);
    const toolResultMessages = agentLoopMessages.slice(
      firstAssistantIndex + 1,
      firstAssistantIndex + 11,
    );
    expect(toolResultMessages).toHaveLength(10);

    // The first eight tool calls should execute normally.
    expect(toolResultMessages[0].content).toBe('{"value":"result1"}');
    expect(toolResultMessages[1].content).toBe('{"value":"result2"}');
    expect(toolResultMessages[7].content).toBe('{"value":"result8"}');

    // The last two should get budget errors.
    expect(toolResultMessages[8].content).toContain('Tool call budget exceeded');
    expect(toolResultMessages[9].content).toContain('Tool call budget exceeded');
  });

  it('unwraps arguments of over-budget tool calls in the generated messages', async () => {
    const onComplete = vi.fn();
    const wrappedArguments = '{"input": {"type": "string", "value": "value"}}';

    let callCount = 0;
    mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
      callCount++;
      if (callCount === 1) {
        for (let toolIndex = 1; toolIndex <= 10; toolIndex++) {
          yield {
            type: 'tool_call',
            call: { id: `call_${toolIndex}`, name: 'test_tool', arguments: wrappedArguments },
          } satisfies StreamEvent;
        }
        yield { type: 'finish', usage } satisfies StreamEvent;
      } else {
        yield { type: 'text', delta: 'Done.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      }
    });

    runAgentLoop({
      modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
      apiKeyId: 'test-key',
      messages: [{ role: 'user', content: 'Test query' }],
      toolRegistry: {
        test_tool: {
          definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
          handler: async () => ({ value: 'ok' }),
        },
      },
      agentName: 'Test Agent',
      onTextChunk: vi.fn(),
      onComplete,
      onError: vi.fn(),
    });

    await expect.poll(() => onComplete).toHaveBeenCalled();

    const toolCalls = onComplete.mock.calls[0]?.[0].agentLoopMessages[0]?.toolCalls;
    expect(toolCalls).toHaveLength(10);
    expect(toolCalls.map((call: { arguments: string }) => call.arguments)).toEqual(
      Array(10).fill('{"input":"value"}'),
    );
  });

  describe('Sentry instrumentation', () => {
    it('creates Sentry span for agent invocation', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onTextChunk = vi.fn();
      const onComplete = vi.fn();
      const onError = vi.fn();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Response' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        agentName: 'Test Agent',
        onTextChunk,
        onComplete,
        onError,
      });

      await expect.poll(() => onComplete).toHaveBeenCalled();

      expect(onError).not.toHaveBeenCalled();
      expect(mockStartSpan).toHaveBeenCalledWith(
        expect.objectContaining({ op: 'gen_ai.invoke_agent' }),
        expect.any(Function),
      );
    });

    it('creates Sentry spans for tool executions', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onTextChunk = vi.fn();
      const onComplete = vi.fn();
      const onError = vi.fn();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Using tool.' } satisfies StreamEvent;
        yield {
          type: 'tool_call',
          call: { id: 'call_1', name: 'test_tool', arguments: '{}' },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      const toolRegistry = {
        test_tool: {
          definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
          handler: async () => ({ value: 'result' }),
        },
      };

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry,
        agentName: 'Test Agent',
        onTextChunk,
        onComplete,
        onError,
      });

      await expect.poll(() => onComplete).toHaveBeenCalled();

      expect(onError).not.toHaveBeenCalled();
      expect(mockStartSpan).toHaveBeenCalledWith(
        expect.objectContaining({ op: 'gen_ai.execute_tool' }),
        expect.any(Function),
      );
    });

    it('creates correct number of Sentry spans for multiple tool calls', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onTextChunk = vi.fn();
      const onComplete = vi.fn();
      const onError = vi.fn();

      let callCount = 0;
      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        callCount++;
        if (callCount === 1) {
          yield {
            type: 'tool_call',
            call: { id: 'call_1', name: 'tool1', arguments: '{}' },
          } satisfies StreamEvent;
          yield {
            type: 'tool_call',
            call: { id: 'call_2', name: 'tool2', arguments: '{}' },
          } satisfies StreamEvent;
          yield { type: 'finish', usage } satisfies StreamEvent;
        } else {
          yield { type: 'text', delta: 'Done' } satisfies StreamEvent;
          yield { type: 'finish', usage } satisfies StreamEvent;
        }
      });

      const toolRegistry = {
        tool1: {
          definition: { name: 'tool1', description: '', parameters: toolParameters({}) },
          handler: async () => ({ value: 'r1' }),
        },
        tool2: {
          definition: { name: 'tool2', description: '', parameters: toolParameters({}) },
          handler: async () => ({ value: 'r2' }),
        },
      };

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry,
        agentName: 'Test Agent',
        onTextChunk,
        onComplete,
        onError,
      });

      await expect.poll(() => onComplete).toHaveBeenCalled();

      expect(onError).not.toHaveBeenCalled();

      // Verify: 1 agent span + 2 tool spans = 3 total
      expect(mockStartSpan).toHaveBeenCalledTimes(3);

      const agentSpanCalls = mockStartSpan.mock.calls.filter(
        (call) => call[0]?.op === 'gen_ai.invoke_agent',
      );
      const toolSpanCalls = mockStartSpan.mock.calls.filter(
        (call) => call[0]?.op === 'gen_ai.execute_tool',
      );

      expect(agentSpanCalls).toHaveLength(1);
      expect(toolSpanCalls).toHaveLength(2);
    });
  });

  describe('generation abortSignal', () => {
    it('forwards the signal to the stream with and without tools', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const abortController = new AbortController();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Response.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      const toolRegistry = {
        test_tool: {
          definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
          handler: async () => ({ value: 'tool result' }),
        },
      };

      const onComplete = vi.fn();

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry,
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk: vi.fn(),
        onComplete,
        onError: vi.fn(),
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      expect(mockGenerateAgenticStreamWithBilling).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        'test-key',
        expect.any(Function),
        expect.objectContaining({ tools: expect.anything(), abortSignal: abortController.signal }),
      );

      mockGenerateAgenticStreamWithBilling.mockClear();
      const onCompleteWithoutTools = vi.fn();

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk: vi.fn(),
        onComplete: onCompleteWithoutTools,
        onError: vi.fn(),
      });

      await vi.waitFor(() => {
        expect(onCompleteWithoutTools).toHaveBeenCalled();
      });

      expect(mockGenerateAgenticStreamWithBilling).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        'test-key',
        expect.any(Function),
        { abortSignal: abortController.signal },
      );
    });

    it('passes the signal to a tool handler as its second argument', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const abortController = new AbortController();
      const handler = vi.fn(async () => ({ value: 'tool result' }));

      let callCount = 0;
      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        callCount++;
        if (callCount === 1) {
          yield {
            type: 'tool_call',
            call: { id: 'call_123', name: 'test_tool', arguments: '{}' },
          } satisfies StreamEvent;
          yield { type: 'finish', usage } satisfies StreamEvent;
        } else {
          yield { type: 'text', delta: 'Done.' } satisfies StreamEvent;
          yield { type: 'finish', usage } satisfies StreamEvent;
        }
      });

      const onComplete = vi.fn();

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry: {
          test_tool: {
            definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
            handler,
          },
        },
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk: vi.fn(),
        onComplete,
        onError: vi.fn(),
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      expect(handler).toHaveBeenCalledWith(
        {},
        { abortSignal: abortController.signal, reportUsage: expect.any(Function) },
      );
    });

    it('stops before the next iteration once aborted and keeps the partial text', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onTextChunk = vi.fn();
      const onComplete = vi.fn();
      const onError = vi.fn();
      const abortController = new AbortController();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Partial answer.' } satisfies StreamEvent;
        yield {
          type: 'tool_call',
          call: { id: 'call_123', name: 'test_tool', arguments: '{}' },
        } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      const toolRegistry = {
        test_tool: {
          definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
          handler: async () => {
            abortController.abort();
            return { value: 'tool result' };
          },
        },
      };

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry,
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk,
        onComplete,
        onError,
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      expect(onError).not.toHaveBeenCalled();
      expect(mockGenerateAgenticStreamWithBilling).toHaveBeenCalledTimes(1);
      expect(onComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          // The partial text belongs to the tool-call message, not to the final message.
          agentLoopMessages: [
            expect.objectContaining({ role: 'assistant', content: 'Partial answer.' }),
            expect.objectContaining({ role: 'tool', toolCallId: 'call_123' }),
            { role: 'assistant', content: '' },
          ],
        }),
      );
    });

    it('does not report an EmptyResponseError when aborted before any text', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onComplete = vi.fn();
      const onError = vi.fn();
      const abortController = new AbortController();
      abortController.abort();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk: vi.fn(),
        onComplete,
        onError,
      });

      await vi.waitFor(() => {
        expect(mockStartSpan).toHaveBeenCalled();
      });
      await flushAsync();

      expect(mockGenerateAgenticStreamWithBilling).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
      expect(onComplete).not.toHaveBeenCalled();
    });

    it('does not run tool handlers when the abort lands before tool execution', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onComplete = vi.fn();
      const onError = vi.fn();
      const abortController = new AbortController();
      const handler = vi.fn(async () => ({ value: 'tool result' }));

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Partial answer.' } satisfies StreamEvent;
        yield {
          type: 'tool_call',
          call: { id: 'call_123', name: 'test_tool', arguments: '{}' },
        } satisfies StreamEvent;
        abortController.abort();
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry: {
          test_tool: {
            definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
            handler,
          },
        },
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk: vi.fn(),
        onComplete,
        onError,
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      expect(handler).not.toHaveBeenCalled();
      expect(mockGenerateAgenticStreamWithBilling).toHaveBeenCalledTimes(1);
      expect(onError).not.toHaveBeenCalled();
      expect(onComplete.mock.calls[0]?.[0].agentLoopMessages.at(-1)).toEqual({
        role: 'assistant',
        content: 'Partial answer.',
      });
    });

    it('keeps the partial text when the stream throws because of the abort', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onComplete = vi.fn();
      const onError = vi.fn();
      const abortController = new AbortController();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Partial.' } satisfies StreamEvent;
        abortController.abort();
        throw new Error('The operation was aborted');
      });

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk: vi.fn(),
        onComplete,
        onError,
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      expect(onError).not.toHaveBeenCalled();
      expect(onComplete.mock.calls[0]?.[0].agentLoopMessages.at(-1)).toEqual({
        role: 'assistant',
        content: 'Partial.',
      });
    });

    it('reports nothing when the stream throws after an abort without any text', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onComplete = vi.fn();
      const onError = vi.fn();
      const abortController = new AbortController();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        abortController.abort();
        if (abortController.signal.aborted) {
          throw new Error('The operation was aborted');
        }
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk: vi.fn(),
        onComplete,
        onError,
      });

      await vi.waitFor(() => {
        expect(abortController.signal.aborted).toBe(true);
      });
      await flushAsync();

      expect(onError).not.toHaveBeenCalled();
      expect(onComplete).not.toHaveBeenCalled();
    });

    it('reports billed usage when the abort leaves usage but no text', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onComplete = vi.fn();
      const onError = vi.fn();
      const abortController = new AbortController();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* (
        _selection: unknown,
        _messages: unknown,
        _apiKeyId: unknown,
        onUsage: (result: {
          usage: TokenUsage;
          priceInCents: number;
          modelId: string;
        }) => Promise<void>,
      ) {
        yield { type: 'finish', usage } satisfies StreamEvent;
        await onUsage({ usage, priceInCents: 7, modelId: 'test-model' });
        abortController.abort();
      });

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        agentName: 'Test Agent',
        abortSignal: abortController.signal,
        onTextChunk: vi.fn(),
        onComplete,
        onError,
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      expect(onError).not.toHaveBeenCalled();
      expect(onComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          priceInCents: 7,
          modelUsages: [{ modelId: 'test-model', usage, priceInCents: 7 }],
        }),
      );
      expect(onComplete.mock.calls[0]?.[0].agentLoopMessages.at(-1)).toEqual({
        role: 'assistant',
        content: '',
      });
    });
  });

  describe('usage on failure', () => {
    it('passes already billed usage to onError', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const onComplete = vi.fn();
      const onError = vi.fn();

      let callCount = 0;
      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* (
        _selection: unknown,
        _messages: unknown,
        _apiKeyId: unknown,
        onUsage: (result: {
          usage: TokenUsage;
          priceInCents: number;
          modelId: string;
        }) => Promise<void>,
      ) {
        callCount++;
        if (callCount === 1) {
          yield { type: 'text', delta: 'First iteration.' } satisfies StreamEvent;
          yield {
            type: 'tool_call',
            call: { id: 'call_1', name: 'test_tool', arguments: '{}' },
          } satisfies StreamEvent;
          yield { type: 'finish', usage } satisfies StreamEvent;
          await onUsage({ usage, priceInCents: 3, modelId: 'test-model' });
          return;
        }

        throw new Error('provider exploded');
      });

      const toolRegistry = {
        test_tool: {
          definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
          handler: async () => ({ value: 'tool result' }),
        },
      };

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry,
        agentName: 'Test Agent',
        onTextChunk: vi.fn(),
        onComplete,
        onError,
      });

      await vi.waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      expect(onComplete).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({
          priceInCents: 3,
          modelUsages: [{ modelId: 'test-model', usage, priceInCents: 3 }],
        }),
      );
    });
  });

  describe('tool call reminder', () => {
    const toolRegistry = {
      test_tool: {
        definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
        handler: async () => ({ value: 'tool result' }),
      },
    };

    async function run(registry?: typeof toolRegistry) {
      const messages: Message[] = [
        { role: 'system', content: 'System prompt' },
        { role: 'user', content: 'First question' },
        { role: 'assistant', content: 'First answer' },
        { role: 'user', content: 'Second question' },
      ];
      const onComplete = vi.fn();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Done.' } satisfies StreamEvent;
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry: registry,
        agentName: 'Test Agent',
        onTextChunk: vi.fn(),
        onComplete,
        onError: vi.fn(),
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      return {
        sentMessages: mockGenerateAgenticStreamWithBilling.mock.calls[0]?.[1] as Message[],
        agentLoopMessages: onComplete.mock.calls[0]?.[0].agentLoopMessages as Message[],
      };
    }

    it('appends the reminder to every user message sent to the provider, but not to others', async () => {
      const { sentMessages } = await run(toolRegistry);

      expect(sentMessages.map((message) => message.role)).toEqual([
        'system',
        'user',
        'assistant',
        'user',
      ]);
      expect(sentMessages[0]?.content).toBe('System prompt');
      expect(sentMessages[2]?.content).toBe('First answer');
      for (const message of sentMessages.filter(({ role }) => role === 'user')) {
        expect(message.content).toMatch(
          /^(First|Second) question\n\n<tool_use>Call tools, don't announce\.<\/tool_use>$/,
        );
      }
    });

    it('keeps earlier messages identical between requests so the prompt cache stays valid', async () => {
      const first = await run(toolRegistry);
      mockGenerateAgenticStreamWithBilling.mockClear();
      const second = await run(toolRegistry);

      expect(second.sentMessages).toEqual(first.sentMessages);
    });

    it('does not persist the reminder in the generated messages', async () => {
      const { agentLoopMessages } = await run(toolRegistry);

      expect(JSON.stringify(agentLoopMessages)).not.toContain('<tool_use>');
    });

    it('keeps tools and reminder on the last iteration and only disables tool choice', async () => {
      const onComplete = vi.fn();

      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* (
        _selection: unknown,
        _messages: unknown,
        _apiKeyId: unknown,
        _onFinish: unknown,
        options: { toolChoice?: string },
      ) {
        if (options.toolChoice === 'none') {
          yield { type: 'text', delta: 'Final answer.' } satisfies StreamEvent;
        } else {
          yield {
            type: 'tool_call',
            call: { id: 'call', name: 'test_tool', arguments: '{}' },
          } satisfies StreamEvent;
        }
        yield { type: 'finish', usage } satisfies StreamEvent;
      });

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages: [{ role: 'user', content: 'Question' }],
        toolRegistry,
        agentName: 'Test Agent',
        onTextChunk: vi.fn(),
        onComplete,
        onError: vi.fn(),
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      const calls = mockGenerateAgenticStreamWithBilling.mock.calls;
      expect(calls.length).toBe(MAX_AGENTIC_ITERATIONS);
      const lastCall = calls[calls.length - 1];
      const previousCall = calls[calls.length - 2];

      expect(previousCall?.[4]).toMatchObject({ toolChoice: 'auto' });
      expect(lastCall?.[4]).toMatchObject({ tools: previousCall?.[4].tools, toolChoice: 'none' });
      expect((lastCall?.[1] as Message[])[0]?.content).toBe(
        (previousCall?.[1] as Message[])[0]?.content,
      );
    });

    it('does not add the reminder without tools', async () => {
      const { sentMessages } = await run();

      expect(sentMessages.map((message) => message.content)).toEqual([
        'System prompt',
        'First question',
        'First answer',
        'Second question',
      ]);
    });
  });

  describe('tool-reported usage', () => {
    it('aggregates usage a tool handler reports into modelUsages and the totals', async () => {
      const messages: Message[] = [{ role: 'user', content: 'Test query' }];
      const toolUsage: TokenUsage = { promptTokens: 5, completionTokens: 2, totalTokens: 7 };
      const onComplete = vi.fn();

      let callCount = 0;
      mockGenerateAgenticStreamWithBilling.mockImplementation(async function* () {
        callCount++;
        if (callCount === 1) {
          yield {
            type: 'tool_call',
            call: { id: 'call_123', name: 'test_tool', arguments: '{}' },
          } satisfies StreamEvent;
          yield { type: 'finish', usage } satisfies StreamEvent;
        } else {
          yield { type: 'text', delta: 'Done.' } satisfies StreamEvent;
          yield { type: 'finish', usage } satisfies StreamEvent;
        }
      });

      const toolRegistry = {
        test_tool: {
          definition: { name: 'test_tool', description: 'Test', parameters: toolParameters({}) },
          handler: async (
            _args: Record<string, unknown>,
            options?: {
              reportUsage?: (usage: ModelUsage) => void;
            },
          ) => {
            options?.reportUsage?.({
              modelId: 'sub-model',
              usage: toolUsage,
              priceInCents: 11,
              provider: 'bifrost-anthropic',
              modelName: 'claude-x',
            });
            return { value: 'tool result' };
          },
        },
      };

      runAgentLoop({
        modelSelection: { modelIds: ['test-model'], modelName: 'Test Model' },
        apiKeyId: 'test-key',
        messages,
        toolRegistry,
        agentName: 'Test Agent',
        onTextChunk: vi.fn(),
        onComplete,
        onError: vi.fn(),
      });

      await vi.waitFor(() => {
        expect(onComplete).toHaveBeenCalled();
      });

      expect(onComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          usage: toolUsage,
          priceInCents: 11,
          modelUsages: expect.arrayContaining([
            {
              modelId: 'sub-model',
              usage: toolUsage,
              priceInCents: 11,
              provider: 'bifrost-anthropic',
              modelName: 'claude-x',
            },
          ]),
        }),
      );
    });
  });
});
