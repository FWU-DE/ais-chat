import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AiGenerationError } from '../../errors';
import type { AiModel } from '../types';
import { constructBifrostImageGenerationFn } from './bifrost';

const {
  generateMock,
  editMock,
  toFileMock,
  openAiConstructorMock,
  instrumentOpenAiClientMock,
  MockOpenAI,
} = vi.hoisted(() => {
  const generateMock = vi.fn();
  const editMock = vi.fn();
  const openAiConstructorMock = vi.fn();
  const toFileMock = vi.fn(async (data: unknown, filename: string, opts: { type: string }) => ({
    __uploadable: true,
    data,
    filename,
    type: opts.type,
  }));

  class MockOpenAI {
    images = { generate: generateMock, edit: editMock };

    constructor(options: unknown) {
      openAiConstructorMock(options);
    }
  }

  const instrumentOpenAiClientMock = vi.fn((client) => client);

  return {
    generateMock,
    editMock,
    toFileMock,
    openAiConstructorMock,
    instrumentOpenAiClientMock,
    MockOpenAI,
  };
});

vi.mock('openai', () => ({ default: MockOpenAI, toFile: toFileMock }));

vi.mock('@sentry/server-utils', () => ({ instrumentOpenAiClient: instrumentOpenAiClientMock }));

vi.mock('../../env', () => ({
  env: {
    bifrostApiKey: 'bifrost-api-key',
    bifrostBaseUrl: 'http://localhost:8089/openai/v1',
  },
}));

// Mirrors the real OpenAI SDK's `APIPromise`: `generate()`/`edit()` return a value with a
// synchronous `withResponse()` method that resolves to the parsed body plus the raw HTTP response.
function mockResponseWithHeaders(data: unknown, headers: Record<string, string> = {}) {
  return {
    withResponse: async () => ({ data, response: { headers: new Headers(headers) } }),
  };
}

describe('constructBifrostImageGenerationFn', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('generates images through the Bifrost responses-compatible surface', async () => {
    generateMock.mockReturnValue(
      mockResponseWithHeaders(
        {
          data: [{ b64_json: 'base64-bifrost-image' }],
          output_format: 'png',
          usage: {
            input_tokens: 13,
            input_tokens_details: {
              text_tokens: 4,
              image_tokens: 9,
            },
            output_tokens: 5,
            output_tokens_details: {
              text_tokens: 2,
              image_tokens: 3,
            },
          },
        },
        {
          'x-bifrost-routing-info-provider': 'azure',
          'x-bifrost-routing-info-model': 'image-model',
        },
      ),
    );

    const model = {
      id: 'model-bifrost-image',
      name: 'image-model',
    } as AiModel;

    const generateImage = constructBifrostImageGenerationFn(model);
    const result = await generateImage({ prompt: 'a cat', model: model.name });

    expect(openAiConstructorMock).toHaveBeenCalledWith({
      apiKey: 'bifrost-api-key',
      baseURL: 'http://localhost:8089/openai/v1',
      defaultHeaders: { 'x-bf-vk': 'bifrost-api-key' },
    });
    expect(generateMock).toHaveBeenCalledWith(
      {
        model: 'image-model',
        prompt: 'a cat',
        n: 1,
        size: 'auto',
        quality: 'medium',
      },
      { signal: undefined },
    );
    expect(result).toEqual({
      data: ['base64-bifrost-image'],
      output_format: 'png',
      usage: {
        input_text_tokens: 4,
        input_image_tokens: 9,
        output_text_tokens: 2,
        output_image_tokens: 3,
      },
      provider: 'azure',
      modelName: 'image-model',
    });
  });

  it('should default input_image_tokens to 0 when the response omits image_tokens for a text-only prompt', async () => {
    generateMock.mockReturnValue(
      mockResponseWithHeaders({
        data: [{ b64_json: 'base64-bifrost-image' }],
        output_format: 'png',
        usage: {
          input_tokens: 26,
          input_tokens_details: {
            text_tokens: 26,
          },
          output_tokens: 1504,
          output_tokens_details: {
            image_tokens: 1056,
            text_tokens: 448,
          },
        },
      }),
    );

    const model = {
      id: 'model-bifrost-image',
      name: 'image-model',
    } as AiModel;

    const generateImage = constructBifrostImageGenerationFn(model);
    const result = await generateImage({ prompt: 'a duck with a hat', model: model.name });

    expect(result.usage).toEqual({
      input_text_tokens: 26,
      input_image_tokens: 0,
      output_text_tokens: 448,
      output_image_tokens: 1056,
    });
  });

  it('uses provided size from options', async () => {
    generateMock.mockReturnValue(
      mockResponseWithHeaders({
        data: [{ b64_json: 'base64-bifrost-image' }],
        output_format: 'png',
        usage: {
          input_tokens: 4,
          input_tokens_details: { text_tokens: 4, image_tokens: 0 },
          output_tokens: 5,
          output_tokens_details: { text_tokens: 2, image_tokens: 3 },
        },
      }),
    );

    const model = {
      id: 'model-bifrost-image',
      name: 'image-model',
    } as AiModel;

    const generateImage = constructBifrostImageGenerationFn(model);
    const signal = new AbortController().signal;
    await generateImage({
      prompt: 'a cat',
      model: model.name,
      options: { size: '1536x1024', signal },
    });

    expect(generateMock).toHaveBeenCalledWith(expect.objectContaining({ size: '1536x1024' }), {
      signal,
    });
  });

  it('preserves logical image model names containing a slash', async () => {
    generateMock.mockReturnValue(
      mockResponseWithHeaders({
        data: [{ b64_json: 'base64-bifrost-image' }],
        output_format: 'png',
        usage: {
          input_tokens: 4,
          input_tokens_details: { text_tokens: 4, image_tokens: 0 },
          output_tokens: 5,
          output_tokens_details: {
            text_tokens: 2,
            image_tokens: 3,
          },
        },
      }),
    );

    const model = {
      id: 'model-bifrost-image',
      name: 'org/image-model',
    } as AiModel;

    const generateImage = constructBifrostImageGenerationFn(model);
    await generateImage({ prompt: 'a cat', model: model.name });

    expect(generateMock).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'org/image-model' }),
      { signal: undefined },
    );
  });

  it.each([false, true])(
    'forwards configured image parameters with input images: %s',
    async (edit) => {
      const response = mockResponseWithHeaders({ data: [{ b64_json: 'image' }] });
      generateMock.mockReturnValue(response);
      editMock.mockReturnValue(response);
      const model = {
        id: 'image-model',
        name: 'configured-model',
        additionalParameters: {
          quality: 'high',
          output_format: 'webp',
          model: 'wrong-model',
          prompt: 'wrong-prompt',
          n: 5,
          size: 'wrong-size',
        },
      } as unknown as AiModel;

      await constructBifrostImageGenerationFn(model)({
        prompt: 'a cat',
        model: model.name,
        options: {
          size: '1024x1024',
          inputImages: edit
            ? [{ data: Buffer.from('image'), filename: 'image.png', mimeType: 'image/png' }]
            : [],
        },
      });

      expect(edit ? editMock : generateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          quality: 'high',
          output_format: 'webp',
          model: 'configured-model',
          prompt: 'a cat',
          n: 1,
          size: '1024x1024',
        }),
        { signal: undefined },
      );
    },
  );

  it('throws when Bifrost returns no image data after mapping', async () => {
    generateMock.mockReturnValue(
      mockResponseWithHeaders({
        data: [{ b64_json: undefined }],
        output_format: 'png',
        usage: {
          input_tokens: 4,
          input_tokens_details: { text_tokens: 4, image_tokens: 0 },
          output_tokens: 5,
          output_tokens_details: {
            text_tokens: 2,
            image_tokens: 3,
          },
        },
      }),
    );

    const model = {
      id: 'model-bifrost-image',
      name: 'image-model',
    } as AiModel;

    const generateImage = constructBifrostImageGenerationFn(model);

    await expect(generateImage({ prompt: 'a cat', model: model.name })).rejects.toBeInstanceOf(
      AiGenerationError,
    );
    await expect(generateImage({ prompt: 'a cat', model: model.name })).rejects.toThrow(
      'No image data received from Bifrost',
    );
  });

  describe('with inputImages', () => {
    const model = {
      id: 'model-bifrost-image',
      name: 'image-model',
    } as AiModel;

    const successfulEditResponse = {
      data: [{ b64_json: 'base64-edited-image' }],
      output_format: 'png',
      usage: {
        input_tokens: 9,
        input_tokens_details: { text_tokens: 7, image_tokens: 2 },
        output_tokens: 8,
        output_tokens_details: { text_tokens: 1, image_tokens: 6 },
      },
    };

    it('calls the images.edit endpoint instead of images.generate when input images are supplied', async () => {
      editMock.mockReturnValue(mockResponseWithHeaders(successfulEditResponse));

      const generateImage = constructBifrostImageGenerationFn(model);
      const signal = new AbortController().signal;
      const result = await generateImage({
        prompt: 'make it cyberpunk',
        model: model.name,
        options: {
          signal,
          size: '1024x1024',
          inputImages: [{ data: Buffer.from('img-a'), mimeType: 'image/png', filename: 'a.png' }],
        },
      });

      expect(generateMock).not.toHaveBeenCalled();
      expect(editMock).toHaveBeenCalledTimes(1);
      expect(editMock).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'image-model',
          prompt: 'make it cyberpunk',
          n: 1,
          size: '1024x1024',
          quality: 'medium',
          image: expect.any(Array),
        }),
        { signal },
      );
      expect(result).toEqual({
        data: ['base64-edited-image'],
        output_format: 'png',
        usage: {
          input_text_tokens: 7,
          input_image_tokens: 2,
          output_text_tokens: 1,
          output_image_tokens: 6,
        },
      });
    });

    it('converts every input image through toFile with matching mime type and filename', async () => {
      editMock.mockReturnValue(mockResponseWithHeaders(successfulEditResponse));

      const generateImage = constructBifrostImageGenerationFn(model);
      await generateImage({
        prompt: 'edit',
        model: model.name,
        options: {
          size: 'auto',
          inputImages: [
            { data: Buffer.from('img-a'), mimeType: 'image/png', filename: 'a.png' },
            { data: Buffer.from('img-b'), mimeType: 'image/jpeg', filename: 'b.jpg' },
          ],
        },
      });

      expect(toFileMock).toHaveBeenCalledTimes(2);
      expect(toFileMock).toHaveBeenNthCalledWith(1, Buffer.from('img-a'), 'a.png', {
        type: 'image/png',
      });
      expect(toFileMock).toHaveBeenNthCalledWith(2, Buffer.from('img-b'), 'b.jpg', {
        type: 'image/jpeg',
      });

      const callArgs = editMock.mock.calls[0]?.[0] as { image: unknown[] };
      expect(callArgs.image).toHaveLength(2);
    });

    it('falls back to images.generate when the inputImages array is empty', async () => {
      generateMock.mockReturnValue(
        mockResponseWithHeaders({
          data: [{ b64_json: 'base64-generated' }],
          output_format: 'png',
          usage: {
            input_tokens: 1,
            input_tokens_details: { text_tokens: 1, image_tokens: 0 },
            output_tokens: 1,
            output_tokens_details: { text_tokens: 0, image_tokens: 1 },
          },
        }),
      );

      const generateImage = constructBifrostImageGenerationFn(model);
      await generateImage({
        prompt: 'a cat',
        model: model.name,
        options: { size: '1024x1024', inputImages: [] },
      });

      expect(editMock).not.toHaveBeenCalled();
      expect(generateMock).toHaveBeenCalledTimes(1);
    });
  });
});
