import { HELP_MODE_ASSISTANT_ID } from '@shared/db/const';
import type {
  AssistantSelectModel,
  CharacterSelectModel,
  LearningScenarioSelectModel,
} from '@shared/db/schema';
import { describe, expect, it } from 'vitest';

import type { ObscuredFederalState } from '@/auth/utils';

import { IMAGE_LIMIT_REACHED_RULE, IMAGE_UNAVAILABLE_RULE } from '../utils/system-prompt';
import { constructChatSystemPrompt } from './system-prompt';

const PERSONAL_CONTEXT = '- Ich unterrichte Mathe an einem Gymnasium in Bremen';

const federalState = {
  id: 'federal-state-1',
  supportContacts: null,
  chatStorageTime: 120,
} as unknown as ObscuredFederalState;

const assistant = {
  id: 'assistant-1',
  name: 'Assistent',
  description: 'Beschreibung',
  instructions: 'Anweisungen',
} as AssistantSelectModel;

const character = {
  id: 'character-1',
  name: 'Goethe',
  description: 'Dichter',
  learningContext: '',
  competence: '',
  specifications: '',
  restrictions: '',
  initialMessage: '',
} as unknown as CharacterSelectModel;

const learningScenario = {
  id: 'learning-scenario-1',
  name: 'Lernszenario',
  description: '',
  studentExercise: 'Aufgabe',
  additionalInstructions: '',
} as unknown as LearningScenarioSelectModel;

describe('constructChatSystemPrompt personal context', () => {
  it('adds the personal context to the general chat', () => {
    const prompt = constructChatSystemPrompt({
      isTeacher: true,
      federalState,
      personalContext: PERSONAL_CONTEXT,
    });

    expect(prompt).toContain('Persönlicher Kontext der Lehrkraft');
    expect(prompt).toContain(PERSONAL_CONTEXT);
  });

  it('adds no personal context section to the general chat without a personal context', () => {
    const prompt = constructChatSystemPrompt({ isTeacher: true, federalState });

    expect(prompt).not.toContain('Persönlicher Kontext der Lehrkraft');
  });

  it.each([
    ['an assistant', { assistant }],
    ['the help assistant', { assistant: { ...assistant, id: HELP_MODE_ASSISTANT_ID } }],
    ['a character', { character }],
    ['a learning scenario', { learningScenario }],
  ])('never adds the personal context to a chat with %s', (_name, customChat) => {
    const prompt = constructChatSystemPrompt({
      ...customChat,
      isTeacher: true,
      federalState,
      personalContext: PERSONAL_CONTEXT,
    });

    expect(prompt).not.toContain(PERSONAL_CONTEXT);
    expect(prompt).not.toContain('Persönlicher Kontext der Lehrkraft');
  });
});

describe('constructChatSystemPrompt topic scope', () => {
  const SCOPE_RULE = 'Beantworte Fragen zu allen Themen, die sich im Unterricht aufgreifen';

  it('allows all topics that can be discussed in class in the general chat', () => {
    const prompt = constructChatSystemPrompt({ isTeacher: true, federalState });

    expect(prompt).toContain(SCOPE_RULE);
  });

  it.each([
    ['the help assistant', { assistant: { ...assistant, id: HELP_MODE_ASSISTANT_ID } }],
    ['a character', { character }],
    ['a learning scenario', { learningScenario }],
  ])('does not widen the topic scope of a chat with %s', (_name, customChat) => {
    const prompt = constructChatSystemPrompt({ ...customChat, isTeacher: true, federalState });

    expect(prompt).not.toContain(SCOPE_RULE);
  });
});

describe('constructChatSystemPrompt image generation', () => {
  it.each([
    ['an assistant', { assistant }],
    ['a character', { character }],
    ['a learning scenario', { learningScenario }],
  ])('passes the image generation state to the prompt of %s', (_name, customChat) => {
    const unavailable = constructChatSystemPrompt({
      ...customChat,
      isTeacher: true,
      federalState,
      imageGeneration: { kind: 'unavailable' },
    });
    const limitReached = constructChatSystemPrompt({
      ...customChat,
      isTeacher: true,
      federalState,
      imageGeneration: { kind: 'limit-reached' },
    });
    const withoutState = constructChatSystemPrompt({
      ...customChat,
      isTeacher: true,
      federalState,
    });

    expect(unavailable).toContain(IMAGE_UNAVAILABLE_RULE);
    expect(limitReached).toContain(IMAGE_LIMIT_REACHED_RULE);
    expect(withoutState).not.toContain(IMAGE_UNAVAILABLE_RULE);
    expect(withoutState).not.toContain(IMAGE_LIMIT_REACHED_RULE);
  });

  it('does not claim in the help prompt that images are impossible in custom chats', () => {
    const prompt = constructChatSystemPrompt({
      assistant: { ...assistant, id: HELP_MODE_ASSISTANT_ID },
      isTeacher: true,
      federalState,
    });

    expect(prompt).not.toContain('Bildwerkzeug nicht verfügbar');
    expect(prompt).not.toContain('geteilten Chats ist das Bildwerkzeug nicht verfügbar');
    expect(prompt).toContain(
      'in den Einstellungen eines Assistenten, Dialogpartners oder Lernszenarios',
    );
  });
});
