import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  generateTextWithBilling: vi.fn(),
  dbGetFederalState: vi.fn(),
  dbGetUserMessagesForPersonalContext: vi.fn(),
  getStrongAuxiliaryModel: vi.fn(),
  userHasReachedTokenPointsLimit: vi.fn(),
  incrementPersonalContextGenerationCounter: vi.fn(),
  dbUpsertUserSettings: vi.fn(),
  dbInsertConversationUsage: vi.fn(),
}));

vi.mock('@ais-chat/ai-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ais-chat/ai-core')>()),
  generateTextWithBilling: mocks.generateTextWithBilling,
}));
vi.mock('@shared/db/functions/federal-state', () => ({
  dbGetFederalState: mocks.dbGetFederalState,
}));
vi.mock('@shared/db/functions/personal-context', () => ({
  dbGetUserMessagesForPersonalContext: mocks.dbGetUserMessagesForPersonalContext,
}));
vi.mock('@shared/llm-models/auxiliary-model-service', () => ({
  getStrongAuxiliaryModel: mocks.getStrongAuxiliaryModel,
}));
vi.mock('@shared/users/usage', () => ({
  userHasReachedTokenPointsLimit: mocks.userHasReachedTokenPointsLimit,
}));
vi.mock('@shared/personal-context/personal-context-meter', () => ({
  incrementPersonalContextGenerationCounter: mocks.incrementPersonalContextGenerationCounter,
}));
// Guard: the generation must never save settings or usage for the user.
vi.mock('@shared/db/functions/user-settings', () => ({
  dbUpsertUserSettings: mocks.dbUpsertUserSettings,
  dbGetUserSettings: vi.fn(),
}));
vi.mock('@shared/db/functions/token-usage', () => ({
  dbInsertConversationUsage: mocks.dbInsertConversationUsage,
}));

import { TokenPointsExceededError } from '@ais-chat/ai-core/errors';
import type { PersonalContextSourceConversation } from '@shared/db/functions/personal-context';
import { PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT } from '@shared/db/schema';
import { ForbiddenError } from '@shared/error';
import type { FederalStateModel } from '@shared/federal-states/types';

import {
  PersonalContextInvalidResponseError,
  PersonalContextNoSourceError,
  PersonalContextTooLongError,
} from './errors';
import {
  generatePersonalContext,
  limitConversationsToCharacterBudget,
  PERSONAL_CONTEXT_SOURCE_DAYS,
} from './personal-context-generation-service';
import {
  PERSONAL_CONTEXT_GENERATION_SYSTEM_PROMPT,
  PERSONAL_CONTEXT_SHORTENING_SYSTEM_PROMPT,
} from './prompt';

const now = new Date('2026-12-17T12:00:00.000Z');

function createUser(isPersonalContextEnabled: boolean | undefined = true) {
  return {
    id: 'user-1',
    userRole: 'teacher' as const,
    federalStateName: 'Bayern (Freistaat)',
    federalState: {
      id: 'DE-BY',
      featureToggles: {
        isStudentAccessEnabled: true,
        isCharacterEnabled: true,
        isSharedChatEnabled: true,
        isCustomGptEnabled: true,
        isShareTemplateWithSchoolEnabled: true,
        isPersonalContextEnabled,
      },
    } as FederalStateModel,
  };
}

function conversation(
  id: string,
  createdAt: string,
  userMessages: string[],
): PersonalContextSourceConversation {
  return { conversationId: id, createdAt: new Date(createdAt), userMessages };
}

function modelReturns(...responses: (string | { text: string; isIncomplete: boolean })[]) {
  for (const response of responses) {
    const value = typeof response === 'string' ? { text: response } : response;
    mocks.generateTextWithBilling.mockResolvedValueOnce({ ...value, priceInCents: 1 });
  }
}

describe('generatePersonalContext', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.userHasReachedTokenPointsLimit.mockResolvedValue(false);
    mocks.dbGetFederalState.mockResolvedValue({ id: 'DE-BY', apiKeyId: 'api-key-1' });
    mocks.getStrongAuxiliaryModel.mockResolvedValue({ id: 'aux-model' });
    mocks.dbGetUserMessagesForPersonalContext.mockResolvedValue([
      conversation('c-2', '2026-12-10T00:00:00.000Z', ['Arbeitsblatt Mathe Klasse 8']),
      conversation('c-1', '2026-11-01T00:00:00.000Z', ['Englischtext A2']),
    ]);
  });

  it('generates a suggestion with the strong auxiliary model from the current text and recent chats', async () => {
    modelReturns('- Ich unterrichte Mathe und Englisch');

    const result = await generatePersonalContext({
      user: createUser(),
      currentContent: '- Gymnasium in Bremen',
      now,
    });

    expect(result).toBe('- Ich unterrichte Mathe und Englisch');
    expect(mocks.getStrongAuxiliaryModel).toHaveBeenCalledWith('DE-BY');
    expect(mocks.generateTextWithBilling).toHaveBeenCalledTimes(1);
    const [modelId, messages, apiKeyId] = mocks.generateTextWithBilling.mock.calls[0]!;
    expect(modelId).toBe('aux-model');
    expect(apiKeyId).toBe('api-key-1');
    expect(messages[0]).toEqual({
      role: 'system',
      content: PERSONAL_CONTEXT_GENERATION_SYSTEM_PROMPT,
    });
    expect(messages[1].content).toContain('- Gymnasium in Bremen');
    expect(messages[1].content).toContain('<federal_state>Bayern (Freistaat)</federal_state>');
    expect(messages[1].content.indexOf('Arbeitsblatt Mathe Klasse 8')).toBeLessThan(
      messages[1].content.indexOf('Englischtext A2'),
    );
  });

  it('omits the federal state from the user prompt when it has no name', async () => {
    modelReturns('- Ich unterrichte Mathe');

    await generatePersonalContext({
      user: { ...createUser(), federalStateName: undefined },
      currentContent: '- Gymnasium in Bremen',
      now,
    });

    const [, messages] = mocks.generateTextWithBilling.mock.calls[0]!;
    expect(messages[1].content).not.toContain('<federal_state>');
    expect(messages[1].content).not.toContain('Unbekanntes Bundesland');
    expect(messages[1].content).toContain('<teacher_messages>');
  });

  it('tells the model the 20,000 character limit', () => {
    expect(PERSONAL_CONTEXT_GENERATION_SYSTEM_PROMPT).toContain(
      `at most ${PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT} characters`,
    );
    expect(PERSONAL_CONTEXT_SHORTENING_SYSTEM_PROMPT).toContain(
      `at most ${PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT} characters`,
    );
  });

  it('reads chats started in the last 90 days', async () => {
    modelReturns('- Text');

    await generatePersonalContext({ user: createUser(), currentContent: '', now });

    expect(mocks.dbGetUserMessagesForPersonalContext).toHaveBeenCalledWith({
      userId: 'user-1',
      startedAfter: new Date(now.getTime() - PERSONAL_CONTEXT_SOURCE_DAYS * 24 * 60 * 60 * 1000),
    });
  });

  it('never saves the suggestion and never charges the user budget', async () => {
    modelReturns('- Text');

    await generatePersonalContext({ user: createUser(), currentContent: '', now });

    expect(mocks.dbUpsertUserSettings).not.toHaveBeenCalled();
    expect(mocks.dbInsertConversationUsage).not.toHaveBeenCalled();
  });

  it('removes a code fence around the suggestion', async () => {
    modelReturns('```markdown\n- Ich unterrichte Physik\n```');

    await expect(
      generatePersonalContext({ user: createUser(), currentContent: '', now }),
    ).resolves.toBe('- Ich unterrichte Physik');
  });

  describe('length limit', () => {
    const tooLong = 'a'.repeat(PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT + 1);

    it('does not retry when the suggestion is within the limit', async () => {
      modelReturns('a'.repeat(PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT));

      await generatePersonalContext({ user: createUser(), currentContent: '', now });

      expect(mocks.generateTextWithBilling).toHaveBeenCalledTimes(1);
      expect(mocks.incrementPersonalContextGenerationCounter).toHaveBeenCalledExactlyOnceWith(
        'success',
      );
    });

    it('retries once with the shortening instruction and returns a short enough result', async () => {
      modelReturns(tooLong, '- Gekürzt');

      const result = await generatePersonalContext({
        user: createUser(),
        currentContent: '',
        now,
      });

      expect(result).toBe('- Gekürzt');
      expect(mocks.generateTextWithBilling).toHaveBeenCalledTimes(2);
      expect(mocks.generateTextWithBilling.mock.calls[1]![1]).toEqual([
        { role: 'system', content: PERSONAL_CONTEXT_SHORTENING_SYSTEM_PROMPT },
        { role: 'user', content: tooLong },
      ]);
      expect(mocks.incrementPersonalContextGenerationCounter).toHaveBeenCalledExactlyOnceWith(
        'success',
      );
    });

    it('fails without a third call when the shortened suggestion is still too long', async () => {
      modelReturns(tooLong, tooLong);

      await expect(
        generatePersonalContext({ user: createUser(), currentContent: '', now }),
      ).rejects.toBeInstanceOf(PersonalContextTooLongError);
      expect(mocks.generateTextWithBilling).toHaveBeenCalledTimes(2);
      expect(mocks.incrementPersonalContextGenerationCounter).toHaveBeenCalledExactlyOnceWith(
        'error',
      );
    });
  });

  describe('empty or incomplete responses', () => {
    const tooLong = 'a'.repeat(PERSONAL_CONTEXT_CONTENT_LENGTH_LIMIT + 1);

    it.each([
      ['empty', ''],
      ['whitespace-only', '  \n\t '],
      ['an empty code block', '```\n\n```'],
    ])('rejects an %s response and counts it as error', async (_name, text) => {
      modelReturns(text);

      await expect(
        generatePersonalContext({ user: createUser(), currentContent: '- Text', now }),
      ).rejects.toBeInstanceOf(PersonalContextInvalidResponseError);
      expect(mocks.generateTextWithBilling).toHaveBeenCalledTimes(1);
      expect(mocks.incrementPersonalContextGenerationCounter).toHaveBeenCalledExactlyOnceWith(
        'error',
      );
    });

    it('rejects a response that stopped before finishing, even if it is short', async () => {
      modelReturns({ text: '- Ich unterrichte Ma', isIncomplete: true });

      await expect(
        generatePersonalContext({ user: createUser(), currentContent: '- Text', now }),
      ).rejects.toBeInstanceOf(PersonalContextInvalidResponseError);
      expect(mocks.incrementPersonalContextGenerationCounter).toHaveBeenCalledExactlyOnceWith(
        'error',
      );
    });

    it.each([
      ['empty', ''],
      ['incomplete', { text: '- Gekürzt, aber abgeschnit', isIncomplete: true }],
    ] as const)('rejects an %s shortening retry', async (_name, retry) => {
      modelReturns(tooLong, retry);

      await expect(
        generatePersonalContext({ user: createUser(), currentContent: '- Text', now }),
      ).rejects.toBeInstanceOf(PersonalContextInvalidResponseError);
      expect(mocks.generateTextWithBilling).toHaveBeenCalledTimes(2);
    });

    it('accepts a complete response', async () => {
      modelReturns({ text: '- Ich unterrichte Mathe', isIncomplete: false });

      await expect(
        generatePersonalContext({ user: createUser(), currentContent: '', now }),
      ).resolves.toBe('- Ich unterrichte Mathe');
    });
  });

  describe('without a model call', () => {
    it('rejects when the feature toggle is off', async () => {
      await expect(
        generatePersonalContext({ user: createUser(false), currentContent: 'Text', now }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(mocks.generateTextWithBilling).not.toHaveBeenCalled();
      expect(mocks.incrementPersonalContextGenerationCounter).not.toHaveBeenCalled();
    });

    it('rejects with TokenPointsExceededError when the budget is used up', async () => {
      mocks.userHasReachedTokenPointsLimit.mockResolvedValue(true);

      await expect(
        generatePersonalContext({ user: createUser(), currentContent: 'Text', now }),
      ).rejects.toBeInstanceOf(TokenPointsExceededError);
      expect(mocks.dbGetUserMessagesForPersonalContext).not.toHaveBeenCalled();
      expect(mocks.generateTextWithBilling).not.toHaveBeenCalled();
      expect(mocks.incrementPersonalContextGenerationCounter).not.toHaveBeenCalled();
    });

    it.each(['', '  \n '])(
      'rejects with PersonalContextNoSourceError without chats and with text %j',
      async (currentContent) => {
        mocks.dbGetUserMessagesForPersonalContext.mockResolvedValue([]);

        await expect(
          generatePersonalContext({ user: createUser(), currentContent, now }),
        ).rejects.toBeInstanceOf(PersonalContextNoSourceError);
        expect(mocks.generateTextWithBilling).not.toHaveBeenCalled();
        expect(mocks.incrementPersonalContextGenerationCounter).not.toHaveBeenCalled();
      },
    );
  });

  it('generates from the current text alone when there are no chats', async () => {
    mocks.dbGetUserMessagesForPersonalContext.mockResolvedValue([]);
    modelReturns('- Gymnasium in Bremen');

    await expect(
      generatePersonalContext({ user: createUser(), currentContent: '- Gymnasium', now }),
    ).resolves.toBe('- Gymnasium in Bremen');
  });

  it('counts a model error once as error and rethrows it', async () => {
    const error = new Error('provider failed');
    mocks.generateTextWithBilling.mockRejectedValueOnce(error);

    await expect(
      generatePersonalContext({ user: createUser(), currentContent: 'Text', now }),
    ).rejects.toBe(error);
    expect(mocks.incrementPersonalContextGenerationCounter).toHaveBeenCalledExactlyOnceWith(
      'error',
    );
  });
});

describe('limitConversationsToCharacterBudget', () => {
  it('keeps the newest chats that fit and drops older ones as a whole', () => {
    const conversations = [
      conversation('new', '2026-12-10', ['a'.repeat(40)]),
      conversation('middle', '2026-12-01', ['b'.repeat(40)]),
      conversation('old', '2026-11-01', ['c'.repeat(40)]),
    ];

    const limited = limitConversationsToCharacterBudget(conversations, 100);

    expect(limited.map((c) => c.conversationId)).toEqual(['new', 'middle']);
    expect(limited[1]!.userMessages).toEqual(['b'.repeat(40)]);
  });

  it('cuts the newest chat when it alone exceeds the budget', () => {
    const limited = limitConversationsToCharacterBudget(
      [conversation('new', '2026-12-10', ['a'.repeat(60), 'b'.repeat(60)])],
      100,
    );

    expect(limited).toEqual([conversation('new', '2026-12-10', ['a'.repeat(60), 'b'.repeat(40)])]);
  });
});
