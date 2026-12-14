import type {
  AgenticStreamFn,
  AiModel,
  GenerationOptions,
  StreamEvent,
  TextGenerationFn,
} from '../types';
import { constructBifrostAgenticStreamFn, constructBifrostTextGenerationFn } from './bifrost';

export async function generateText(
  model: AiModel,
  messages: Parameters<TextGenerationFn>[0]['messages'],
  options?: GenerationOptions,
) {
  return constructBifrostTextGenerationFn(model)({ messages, model: model.name, ...options });
}

export function generateAgenticStream(
  model: AiModel,
  messages: Parameters<AgenticStreamFn>[0]['messages'],
  options?: GenerationOptions,
): AsyncGenerator<StreamEvent> {
  return constructBifrostAgenticStreamFn(model)({ messages, model: model.name, ...options });
}
