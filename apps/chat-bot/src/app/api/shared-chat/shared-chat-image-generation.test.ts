import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getImageModelsWithDefaultMock: vi.fn() }));

vi.mock('@shared/image-generation/image-generation-service', () => ({
  getImageModelsWithDefault: mocks.getImageModelsWithDefaultMock,
}));

import { getSharedChatImageGeneration } from './shared-chat-image-generation';

const imageModel = { id: 'image' };
const federalState = (isImageGenerationEnabled: boolean | undefined) =>
  ({ id: 'federal-state-1', featureToggles: { isImageGenerationEnabled } }) as never;
const imageCall = { name: 'generate_image' };
const answerWithImage = [
  { role: 'user' },
  { role: 'assistant', toolCalls: [imageCall] },
  { role: 'tool' },
  { role: 'assistant' },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getImageModelsWithDefaultMock.mockResolvedValue({ defaultImageModel: imageModel });
});

describe('getSharedChatImageGeneration', () => {
  it('tells the remaining count while attempts are below the limit', async () => {
    const result = await getSharedChatImageGeneration({
      federalState: federalState(true),
      entity: { isImageGenerationEnabled: true, imageGenerationLimit: 3 },
      messages: answerWithImage,
    });

    expect(result).toEqual({ imageModel, promptState: { kind: 'remaining', count: 2 } });
  });

  it('withdraws the tool when the attempts of the session reach the limit', async () => {
    const result = await getSharedChatImageGeneration({
      federalState: federalState(true),
      entity: { isImageGenerationEnabled: true, imageGenerationLimit: 2 },
      messages: [...answerWithImage, ...answerWithImage],
    });

    expect(result).toEqual({ promptState: { kind: 'limit-reached' } });
  });

  it('counts the attempts of the session only, so a new session starts again', async () => {
    const result = await getSharedChatImageGeneration({
      federalState: federalState(true),
      entity: { isImageGenerationEnabled: true, imageGenerationLimit: 1 },
      messages: [],
    });

    expect(result).toEqual({ imageModel, promptState: { kind: 'remaining', count: 1 } });
  });

  it('does not load the image model while the option is off', async () => {
    const result = await getSharedChatImageGeneration({
      federalState: federalState(true),
      entity: { isImageGenerationEnabled: false, imageGenerationLimit: 3 },
      messages: [],
    });

    expect(mocks.getImageModelsWithDefaultMock).not.toHaveBeenCalled();
    expect(result).toEqual({ promptState: { kind: 'unavailable' } });
  });

  it.each([false, undefined])(
    'offers nothing and says nothing while the feature toggle is %s',
    async (toggle) => {
      const result = await getSharedChatImageGeneration({
        federalState: federalState(toggle),
        entity: { isImageGenerationEnabled: true, imageGenerationLimit: 3 },
        messages: [],
      });

      expect(mocks.getImageModelsWithDefaultMock).not.toHaveBeenCalled();
      expect(result).toEqual({});
    },
  );

  it('does not offer the tool without an image model of the federal state', async () => {
    mocks.getImageModelsWithDefaultMock.mockResolvedValue({});

    const result = await getSharedChatImageGeneration({
      federalState: federalState(true),
      entity: { isImageGenerationEnabled: true, imageGenerationLimit: 5 },
      messages: [],
    });

    expect(result).toEqual({ promptState: { kind: 'unavailable' } });
  });
});
