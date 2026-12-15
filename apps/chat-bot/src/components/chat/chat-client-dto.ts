import type {
  AssistantSelectModel,
  CharacterSelectModel,
  LearningScenarioSelectModel,
} from '@shared/db/schema';

import { isAiSimulated } from '@/components/custom-chat/ai-label/ai-label';

/**
 * Only send fields consumed by the chat UI, not full configuration/database rows.
 * Pick narrows the types; explicit projections also remove other properties at runtime.
 */
type ChatFields = 'id' | 'name' | 'description' | 'isSpeechEnabled' | 'speechOnly' | 'voice';
type ChatDerivedFields = { description: string; isAiSimulated: boolean };

export type ChatAssistantDto = Pick<AssistantSelectModel, ChatFields> & ChatDerivedFields;
export type ChatCharacterDto = Pick<CharacterSelectModel, ChatFields> & ChatDerivedFields;
export type ChatLearningScenarioDto = Pick<
  LearningScenarioSelectModel,
  ChatFields | 'studentExercise'
> &
  ChatDerivedFields;

export function toChatAssistantDto(source: AssistantSelectModel): ChatAssistantDto {
  return {
    id: source.id,
    name: source.name,
    description: source.description ?? '',
    isSpeechEnabled: source.isSpeechEnabled,
    speechOnly: source.speechOnly,
    voice: source.voice,
    isAiSimulated: isAiSimulated(source.filterGroup?.categories),
  };
}

export function toChatCharacterDto(source: CharacterSelectModel): ChatCharacterDto {
  return {
    id: source.id,
    name: source.name,
    description: source.description ?? '',
    isSpeechEnabled: source.isSpeechEnabled,
    speechOnly: source.speechOnly,
    voice: source.voice,
    isAiSimulated: isAiSimulated(source.filterGroup?.categories),
  };
}

export function toChatLearningScenarioDto(
  source: LearningScenarioSelectModel,
): ChatLearningScenarioDto {
  return {
    id: source.id,
    name: source.name,
    description: source.description ?? '',
    isSpeechEnabled: source.isSpeechEnabled,
    speechOnly: source.speechOnly,
    voice: source.voice,
    studentExercise: source.studentExercise,
    isAiSimulated: isAiSimulated(source.filterGroup?.categories),
  };
}
