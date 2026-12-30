import { AiGenerationError, generateTextWithBilling } from '@ais-chat/ai-core';
import { TokenPointsExceededError } from '@ais-chat/ai-core/errors';
import { dbGetFederalState } from '@shared/db/functions/federal-state';
import {
  dbGetUserMessagesForPersonalContext,
  type PersonalContextSourceConversation,
} from '@shared/db/functions/personal-context';
import { PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT, type UserRole } from '@shared/db/schema';
import { ForbiddenError } from '@shared/error';
import { getFederalStateNameById } from '@shared/federal-states/federal-state-names';
import type { FederalStateModel } from '@shared/federal-states/types';
import { getStrongAuxiliaryModel } from '@shared/llm-models/auxiliary-model-service';
import { incrementPersonalContextGenerationCounter } from '@shared/personal-context/personal-context-meter';
import { userHasReachedTokenPointsLimit } from '@shared/users/usage';

import {
  PersonalContextInvalidResponseError,
  PersonalContextNoSourceError,
  PersonalContextTooLongError,
} from './errors';
import {
  constructPersonalContextGenerationUserPrompt,
  PERSONAL_CONTEXT_GENERATION_SYSTEM_PROMPT,
  PERSONAL_CONTEXT_SHORTENING_SYSTEM_PROMPT,
} from './prompt';

export const PERSONAL_CONTEXT_SOURCE_DAYS = 90;
/** Characters of chat messages sent to the model; older chats beyond this are left out. */
export const PERSONAL_CONTEXT_SOURCE_CHARACTER_BUDGET = 100_000;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

type GenerationUser = {
  id: string;
  userRole: UserRole;
  federalState: FederalStateModel;
};

/**
 * Generates a suggestion for the personal context from the current text and the user's own
 * messages in general chats and assistant chats started in the last 90 days.
 * The suggestion is only returned, never saved; the client saves it like a manual edit.
 * The model call is billed to the federal state's API key, but not to the user's budget.
 */
export async function generatePersonalContext({
  user,
  currentContent,
  now = new Date(),
}: {
  user: GenerationUser;
  currentContent: string;
  now?: Date;
}): Promise<string> {
  if (user.federalState.featureToggles.isPersonalContextEnabled !== true) {
    throw new ForbiddenError('Personal context is not enabled for this federal state');
  }

  if (await userHasReachedTokenPointsLimit({ user })) {
    throw new TokenPointsExceededError();
  }

  const conversations = await dbGetUserMessagesForPersonalContext({
    userId: user.id,
    startedAfter: new Date(now.getTime() - PERSONAL_CONTEXT_SOURCE_DAYS * DAY_IN_MS),
  });
  if (conversations.length === 0 && currentContent.trim().length === 0) {
    throw new PersonalContextNoSourceError();
  }

  const [{ apiKeyId }, model] = await Promise.all([
    dbGetFederalState(user.federalState.id),
    getStrongAuxiliaryModel(user.federalState.id),
  ]);
  if (!apiKeyId) {
    throw new AiGenerationError(`No API key configured for federal state ${user.federalState.id}`);
  }

  // From here on the model is called, so every generation is counted exactly once.
  try {
    const suggestion = await generateWithLengthLimit({
      modelId: model.id,
      apiKeyId,
      userPrompt: constructPersonalContextGenerationUserPrompt({
        currentContent,
        federalStateName: getFederalStateNameById(user.federalState.id),
        conversations: limitConversationsToCharacterBudget(conversations),
      }),
    });
    incrementPersonalContextGenerationCounter('success');
    return suggestion;
  } catch (error) {
    incrementPersonalContextGenerationCounter('error');
    throw error;
  }
}

async function generateWithLengthLimit({
  modelId,
  apiKeyId,
  userPrompt,
}: {
  modelId: string;
  apiKeyId: string;
  userPrompt: string;
}) {
  const suggestion = await generateText({
    modelId,
    apiKeyId,
    systemPrompt: PERSONAL_CONTEXT_GENERATION_SYSTEM_PROMPT,
    userPrompt,
  });
  if (suggestion.length <= PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT) {
    return suggestion;
  }

  const shortenedSuggestion = await generateText({
    modelId,
    apiKeyId,
    systemPrompt: PERSONAL_CONTEXT_SHORTENING_SYSTEM_PROMPT,
    userPrompt: suggestion,
  });
  if (shortenedSuggestion.length <= PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT) {
    return shortenedSuggestion;
  }

  throw new PersonalContextTooLongError();
}

async function generateText({
  modelId,
  apiKeyId,
  systemPrompt,
  userPrompt,
}: {
  modelId: string;
  apiKeyId: string;
  systemPrompt: string;
  userPrompt: string;
}) {
  const result = await generateTextWithBilling(
    modelId,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    apiKeyId,
  );
  // Never replace the teacher's text with nothing or with a cut-off answer.
  const text = stripCodeFence(result.text);
  if (result.isIncomplete === true || text.length === 0) {
    throw new PersonalContextInvalidResponseError();
  }
  return text;
}

function stripCodeFence(text: string): string {
  const match = /^```[a-z]*\n([\s\S]*?)\n?```$/i.exec(text.trim());
  return (match?.[1] ?? text).trim();
}

/**
 * Keeps the most recently started chats that fit into the character budget. Whole chats are
 * dropped, so the model never sees a cut-off chat. The newest chat is always kept and cut if
 * needed, so a single very long chat still contributes.
 */
export function limitConversationsToCharacterBudget(
  conversations: PersonalContextSourceConversation[],
  characterBudget: number = PERSONAL_CONTEXT_SOURCE_CHARACTER_BUDGET,
): PersonalContextSourceConversation[] {
  const limited: PersonalContextSourceConversation[] = [];
  let usedCharacters = 0;

  for (const conversation of conversations) {
    const length = conversation.userMessages.reduce((sum, message) => sum + message.length, 0);
    if (usedCharacters + length > characterBudget) {
      if (limited.length === 0) {
        limited.push(truncateConversation(conversation, characterBudget));
      }
      break;
    }
    limited.push(conversation);
    usedCharacters += length;
  }

  return limited;
}

function truncateConversation(
  conversation: PersonalContextSourceConversation,
  characterBudget: number,
): PersonalContextSourceConversation {
  const userMessages: string[] = [];
  let remaining = characterBudget;
  for (const message of conversation.userMessages) {
    if (remaining <= 0) break;
    userMessages.push(message.slice(0, remaining));
    remaining -= message.length;
  }
  return { ...conversation, userMessages };
}
