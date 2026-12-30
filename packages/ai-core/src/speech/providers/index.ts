import type { AiModel, SpeechGenerationFn, SpeechStreamGenerationFn } from '../types';
import {
  constructBifrostSpeechGenerationFn,
  constructBifrostStreamingSpeechGenerationFn,
} from './bifrost';

export function getSpeechGenerationFn(model: AiModel): SpeechGenerationFn {
  return constructBifrostSpeechGenerationFn(model);
}

export function getStreamingSpeechGenerationFn(model: AiModel): SpeechStreamGenerationFn {
  return constructBifrostStreamingSpeechGenerationFn(model);
}
