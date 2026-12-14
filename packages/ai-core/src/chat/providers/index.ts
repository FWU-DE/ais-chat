import type {
  AgenticStreamFn,
  AiModel,
  GenerationOptions,
  StreamEvent,
  TextGenerationFn,
  TextStreamFn,
} from '../types';
import {
  constructBifrostAgenticStreamFn,
  constructBifrostTextGenerationFn,
  constructBifrostTextStreamFn,
} from './bifrost';

export async function generateText(
  model: AiModel,
  messages: Parameters<TextGenerationFn>[0]['messages'],
  options?: GenerationOptions,
) {
  return constructBifrostTextGenerationFn(model)({ messages, model: model.name, ...options });
}

export function generateTextStream(
  model: AiModel,
  messages: Parameters<TextStreamFn>[0]['messages'],
  onComplete?: Parameters<TextStreamFn>[1],
  options?: GenerationOptions,
): AsyncGenerator<string> {
  return constructBifrostTextStreamFn(model)(
    { messages, model: model.name, ...options },
    onComplete,
  );
}

export function generateAgenticStream(
  model: AiModel,
  messages: Parameters<AgenticStreamFn>[0]['messages'],
  options?: GenerationOptions,
): AsyncGenerator<StreamEvent> {
  return constructBifrostAgenticStreamFn(model)({ messages, model: model.name, ...options });
}
