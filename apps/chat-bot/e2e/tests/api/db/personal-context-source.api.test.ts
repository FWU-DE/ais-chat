import test, { expect } from '@playwright/test';
import { db } from '@shared/db';
import { HELP_MODE_ASSISTANT_ID } from '@shared/db/const';
import { dbGetUserMessagesForPersonalContext } from '@shared/db/functions/personal-context';
import {
  assistantTable,
  characterTable,
  conversationMessageTable,
  conversationTable,
  learningScenarioTable,
  userTable,
} from '@shared/db/schema';
import { generateUUID } from '@shared/utils/uuid';
import { eq } from 'drizzle-orm';

const DAY_MS = 24 * 60 * 60 * 1000;

test.describe('dbGetUserMessagesForPersonalContext', () => {
  let userId: string;
  let otherUserId: string;
  const now = new Date();
  const startedAfter = new Date(now.getTime() - 90 * DAY_MS);
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS);

  async function insertConversation(
    name: string,
    values: Partial<typeof conversationTable.$inferInsert> = {},
    messages: { role: 'user' | 'assistant'; content: string; deleted?: boolean }[] = [
      { role: 'user', content: `${name}: Frage` },
      { role: 'assistant', content: `${name}: Antwort` },
    ],
  ) {
    const [conversation] = await db
      .insert(conversationTable)
      .values({ userId, name, ...values })
      .returning();
    await db.insert(conversationMessageTable).values(
      messages.map((message, index) => ({
        conversationId: conversation!.id,
        userId: values.userId ?? userId,
        role: message.role,
        content: message.content,
        orderNumber: index,
        modelName: 'mock',
        // Recent messages, so only the conversation start decides.
        createdAt: now,
        deletedAt: message.deleted ? now : null,
      })),
    );
    return conversation!;
  }

  test.beforeAll(async () => {
    const [user] = await db
      .insert(userTable)
      .values({ schoolIds: [], userRole: 'teacher' })
      .returning();
    const [otherUser] = await db
      .insert(userTable)
      .values({ schoolIds: [], userRole: 'teacher' })
      .returning();
    userId = user!.id;
    otherUserId = otherUser!.id;
  });

  test.afterAll(async () => {
    for (const id of [userId, otherUserId]) {
      await db.delete(conversationTable).where(eq(conversationTable.userId, id));
      await db.delete(assistantTable).where(eq(assistantTable.userId, id));
      await db.delete(characterTable).where(eq(characterTable.userId, id));
      await db.delete(learningScenarioTable).where(eq(learningScenarioTable.userId, id));
      await db.delete(userTable).where(eq(userTable.id, id));
    }
  });

  test(
    'returns only user messages of own general and assistant chats started in the last 90 days',
    { tag: '@smoke' },
    async () => {
      const modelId = generateUUID();
      const [assistant] = await db
        .insert(assistantTable)
        .values({ name: 'E2E Assistent', systemPrompt: '', userId })
        .returning();
      const [character] = await db
        .insert(characterTable)
        .values({ name: 'E2E Dialogpartner', userId, modelId })
        .returning();
      const [learningScenario] = await db
        .insert(learningScenarioTable)
        .values({ name: 'E2E Lernszenario', userId, modelId })
        .returning();

      await insertConversation('general-new', { createdAt: daysAgo(1) }, [
        { role: 'user', content: 'general-new: erste Frage' },
        { role: 'assistant', content: 'general-new: Antwort' },
        { role: 'user', content: 'general-new: gelöschte Frage', deleted: true },
        { role: 'user', content: 'general-new: zweite Frage' },
      ]);
      await insertConversation('assistant-chat', {
        createdAt: daysAgo(10),
        assistantId: assistant!.id,
      });
      await insertConversation('general-89-days', { createdAt: daysAgo(89) });
      // Started before the 90 days, but with recent messages: excluded.
      await insertConversation('general-91-days', { createdAt: daysAgo(91) });
      await insertConversation('help-assistant', {
        createdAt: daysAgo(2),
        assistantId: HELP_MODE_ASSISTANT_ID,
      });
      await insertConversation('character-chat', {
        createdAt: daysAgo(2),
        characterId: character!.id,
      });
      await insertConversation('learning-scenario-chat', {
        createdAt: daysAgo(2),
        learningScenarioId: learningScenario!.id,
      });
      await insertConversation('image-generation', {
        createdAt: daysAgo(2),
        type: 'image-generation',
      });
      await insertConversation('deleted-chat', { createdAt: daysAgo(2), deletedAt: now });
      await insertConversation('other-user', { createdAt: daysAgo(1), userId: otherUserId });

      const result = await dbGetUserMessagesForPersonalContext({
        userId,
        startedAfter,
        characterBudget: 100_000,
      });

      expect(result.map((conversation) => conversation.userMessages)).toEqual([
        ['general-new: erste Frage', 'general-new: zweite Frage'],
        ['assistant-chat: Frage'],
        ['general-89-days: Frage'],
      ]);
    },
  );

  test(
    'loads only the newest chats that fit into the character budget',
    { tag: '@smoke' },
    async () => {
      await db.delete(conversationTable).where(eq(conversationTable.userId, userId));
      const content = (name: string) => `${name}: ${'x'.repeat(100)}`;
      await insertConversation('budget-newest', { createdAt: daysAgo(1) }, [
        { role: 'user', content: content('budget-newest') },
      ]);
      await insertConversation('budget-middle', { createdAt: daysAgo(2) }, [
        { role: 'user', content: content('budget-middle') },
      ]);
      await insertConversation('budget-oldest', { createdAt: daysAgo(3) }, [
        { role: 'user', content: content('budget-oldest') },
      ]);
      const chatLength = content('budget-newest').length;

      const load = async (characterBudget: number) =>
        (await dbGetUserMessagesForPersonalContext({ userId, startedAfter, characterBudget })).map(
          (conversation) => conversation.userMessages,
        );

      // The newest chat is always loaded, even if it alone exceeds the budget.
      expect(await load(chatLength - 1)).toEqual([[content('budget-newest')]]);
      expect(await load(chatLength)).toEqual([[content('budget-newest')]]);
      expect(await load(2 * chatLength)).toEqual([
        [content('budget-newest')],
        [content('budget-middle')],
      ]);
      expect(await load(3 * chatLength)).toEqual([
        [content('budget-newest')],
        [content('budget-middle')],
        [content('budget-oldest')],
      ]);
    },
  );
});
