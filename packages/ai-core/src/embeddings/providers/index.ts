import type { AiModel } from '../types';
import { constructBifrostEmbeddingGenerationFn } from './bifrost';

export async function generateEmbeddings(model: AiModel, texts: string[]) {
  return constructBifrostEmbeddingGenerationFn(model)({ texts, model: model.name });
}
