import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiModel } from '../types';
import { constructBifrostImageGenerationFn } from './bifrost';
import { generateImage } from './index';

vi.mock('./bifrost', () => ({
  constructBifrostImageGenerationFn: vi.fn(),
}));

const mockConstructBifrostImageGenerationFn = vi.mocked(constructBifrostImageGenerationFn);

describe('generateImage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('generates an image through Bifrost', async () => {
    const model = { id: 'model-123', name: 'bifrost-model' } as AiModel;
    const mockGenerationFn = vi.fn().mockResolvedValue({
      data: ['base64-image-data'],
      output_format: 'png',
    });
    mockConstructBifrostImageGenerationFn.mockReturnValue(mockGenerationFn);

    const result = await generateImage(model, 'test prompt');

    expect(mockConstructBifrostImageGenerationFn).toHaveBeenCalledWith(model);
    expect(mockGenerationFn).toHaveBeenCalledWith({
      prompt: 'test prompt',
      model: 'bifrost-model',
    });
    expect(result).toEqual({ data: ['base64-image-data'], output_format: 'png' });
  });

  it('passes the request options to the generation function', async () => {
    const model = { id: 'model-123', name: 'bifrost-model' } as AiModel;
    const mockGenerationFn = vi.fn().mockResolvedValue({ data: ['base64-image-data'] });
    mockConstructBifrostImageGenerationFn.mockReturnValue(mockGenerationFn);

    await generateImage(model, 'test prompt', { size: '1024x1024' });

    expect(mockGenerationFn).toHaveBeenCalledWith({
      prompt: 'test prompt',
      model: 'bifrost-model',
      options: { size: '1024x1024' },
    });
  });
});
