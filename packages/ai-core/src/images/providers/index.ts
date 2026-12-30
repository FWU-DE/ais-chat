import type { AiModel, ImageGenerationRequestOptions } from '../types';
import { constructBifrostImageGenerationFn } from './bifrost';

export async function generateImage(
  model: AiModel,
  prompt: string,
  options?: ImageGenerationRequestOptions,
) {
  return constructBifrostImageGenerationFn(model)({ prompt, model: model.name, options });
}
