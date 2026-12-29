import { describe, expect, it } from 'vitest';

import {
  countImageGenerationAttempts,
  resolveCustomChatImageGeneration,
} from './generate-image-availability';

const imageCall = { name: 'generate_image' };
const answerWithImage = [
  { role: 'user' },
  { role: 'assistant', toolCalls: [imageCall] },
  { role: 'tool' },
  { role: 'assistant' },
];
const answerWithoutImage = [{ role: 'user' }, { role: 'assistant' }];

describe('countImageGenerationAttempts', () => {
  it('counts nothing without messages and without image tool calls', () => {
    expect(countImageGenerationAttempts([])).toBe(0);
    expect(countImageGenerationAttempts(answerWithoutImage)).toBe(0);
    expect(
      countImageGenerationAttempts([
        { role: 'user' },
        { role: 'assistant', toolCalls: [{ name: 'web_search' }] },
      ]),
    ).toBe(0);
  });

  it('counts each answer with an image tool call once, also when it failed', () => {
    expect(countImageGenerationAttempts(answerWithImage)).toBe(1);
    expect(
      countImageGenerationAttempts([...answerWithImage, ...answerWithoutImage, ...answerWithImage]),
    ).toBe(2);
  });

  it('does not count a rejected repeated call in the same answer as a further attempt', () => {
    expect(
      countImageGenerationAttempts([
        { role: 'user' },
        { role: 'assistant', toolCalls: [imageCall, imageCall] },
        { role: 'tool' },
        { role: 'tool' },
        { role: 'assistant', toolCalls: [imageCall] },
        { role: 'tool' },
        { role: 'assistant' },
      ]),
    ).toBe(1);
  });

  it('ignores tool calls that are null', () => {
    expect(
      countImageGenerationAttempts([{ role: 'user' }, { role: 'assistant', toolCalls: null }]),
    ).toBe(0);
  });
});

describe('resolveCustomChatImageGeneration', () => {
  const imageModel = { id: 'image-model' };
  const enabled = { isFeatureEnabled: true, isOptionEnabled: true, imageModel, attempts: 0 };

  it('offers nothing and says nothing while the feature toggle is off', () => {
    expect(
      resolveCustomChatImageGeneration({ ...enabled, isFeatureEnabled: false, limit: undefined }),
    ).toEqual({});
  });

  it('tells the LLM that images are not possible while the option is off', () => {
    expect(
      resolveCustomChatImageGeneration({ ...enabled, isOptionEnabled: false, limit: undefined }),
    ).toEqual({ promptState: { kind: 'unavailable' } });
  });

  it('does not offer the tool without an image model', () => {
    expect(
      resolveCustomChatImageGeneration({ ...enabled, imageModel: undefined, limit: undefined }),
    ).toEqual({ promptState: { kind: 'unavailable' } });
  });

  it('offers the tool without a limit and without a remaining count', () => {
    expect(
      resolveCustomChatImageGeneration({ ...enabled, attempts: 99, limit: undefined }),
    ).toEqual({
      imageModel,
    });
  });

  it('offers the tool with the remaining count while attempts are below the limit', () => {
    expect(resolveCustomChatImageGeneration({ ...enabled, attempts: 1, limit: 3 })).toEqual({
      imageModel,
      promptState: { kind: 'remaining', count: 2 },
    });
  });

  it.each([3, 4])('withdraws the tool when attempts (%s) reach the limit of 3', (attempts) => {
    expect(resolveCustomChatImageGeneration({ ...enabled, attempts, limit: 3 })).toEqual({
      promptState: { kind: 'limit-reached' },
    });
  });
});
