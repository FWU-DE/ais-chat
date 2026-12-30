import test, { expect } from '@playwright/test';
import { db } from '@shared/db';
import { dbDeleteOutdatedConversations } from '@shared/db/functions/conversation';
import {
  conversationMessageTable,
  conversationTable,
  federalStateTable,
  userTable,
} from '@shared/db/schema';
import { addDays } from '@shared/utils/date';
import { generateUUID } from '@shared/utils/uuid';
import { eq, inArray } from 'drizzle-orm';

import { E2E_FEDERAL_STATE } from '../../../utils/const';

const STATE_90_DAYS = `E2E-RETENTION-90-${generateUUID()}`;
const STATE_30_DAYS = `E2E-RETENTION-30-${generateUUID()}`;

const daysAgo = (days: number) => addDays(new Date(), -days);

type TestMessage = { createdDaysAgo: number; deleted?: boolean };

const userIds: string[] = [];
const conversationIds: string[] = [];

async function createUser(federalStateId: string | null) {
  const [user] = await db
    .insert(userTable)
    .values({ schoolIds: [], userRole: 'teacher', federalStateId })
    .returning();
  if (!user) throw new Error('Failed to create user');
  userIds.push(user.id);
  return user;
}

async function createConversation({
  userId,
  createdDaysAgo,
  messages = [],
}: {
  userId: string;
  createdDaysAgo: number;
  messages?: TestMessage[];
}) {
  const [conversation] = await db
    .insert(conversationTable)
    .values({ userId, name: 'E2E retention', createdAt: daysAgo(createdDaysAgo) })
    .returning();
  if (!conversation) throw new Error('Failed to create conversation');
  conversationIds.push(conversation.id);

  if (messages.length > 0) {
    await db.insert(conversationMessageTable).values(
      messages.map((message, index) => ({
        conversationId: conversation.id,
        userId,
        content: 'E2E content',
        role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
        orderNumber: index + 1,
        modelName: 'e2e-model',
        createdAt: daysAgo(message.createdDaysAgo),
        deletedAt: message.deleted ? daysAgo(message.createdDaysAgo) : null,
      })),
    );
  }
  return conversation.id;
}

async function getConversation(conversationId: string) {
  const [conversation] = await db
    .select()
    .from(conversationTable)
    .where(eq(conversationTable.id, conversationId));
  return conversation;
}

// Calls the DB function instead of the cleanup route: the route also deletes files that are uploaded
// but not sent yet, which would break upload tests running in parallel.
test.describe('retention period starts with the last use', { tag: '@smoke' }, () => {
  test.beforeAll(async () => {
    const [template] = await db
      .select()
      .from(federalStateTable)
      .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));
    if (!template) throw new Error('Failed to find the E2E federal state');

    await db.insert(federalStateTable).values([
      { ...template, id: STATE_90_DAYS, chatStorageTime: 90, apiKeyId: null },
      { ...template, id: STATE_30_DAYS, chatStorageTime: 30, apiKeyId: null },
    ]);
  });

  test.afterAll(async () => {
    if (conversationIds.length > 0) {
      await db.delete(conversationTable).where(inArray(conversationTable.id, conversationIds));
    }
    if (userIds.length > 0) {
      await db.delete(userTable).where(inArray(userTable.id, userIds));
    }
    await db
      .delete(federalStateTable)
      .where(inArray(federalStateTable.id, [STATE_90_DAYS, STATE_30_DAYS]));
  });

  test('keeps and deletes chats depending on their last use', async () => {
    const user90 = await createUser(STATE_90_DAYS);
    const user30 = await createUser(STATE_30_DAYS);
    const userWithoutState = await createUser(null);

    // AC-2: created long ago, but used recently
    const oldWithRecentMessage = await createConversation({
      userId: user90.id,
      createdDaysAgo: 100,
      messages: [{ createdDaysAgo: 100 }, { createdDaysAgo: 5 }],
    });
    // AC-1: last use is older than x days
    const oldWithOldMessages = await createConversation({
      userId: user90.id,
      createdDaysAgo: 100,
      messages: [{ createdDaysAgo: 100 }, { createdDaysAgo: 95 }],
    });
    // AC-3 and AC-4
    const oldWithoutMessages = await createConversation({
      userId: user90.id,
      createdDaysAgo: 100,
    });
    const recentWithoutMessages = await createConversation({
      userId: user90.id,
      createdDaysAgo: 10,
    });
    // AC-8: the answer of a failed regeneration was removed, the retention period does not shrink
    const failedRegeneration = await createConversation({
      userId: user90.id,
      createdDaysAgo: 100,
      messages: [{ createdDaysAgo: 100 }, { createdDaysAgo: 5, deleted: true }],
    });
    // AC-9: renaming does not extend the retention period
    const renamed = await createConversation({
      userId: user90.id,
      createdDaysAgo: 100,
      messages: [{ createdDaysAgo: 100 }, { createdDaysAgo: 95 }],
    });
    await db
      .update(conversationTable)
      .set({ name: 'Renamed chat' })
      .where(eq(conversationTable.id, renamed));
    // AC-10: the same last use is kept with x = 90 and deleted with x = 30
    const lastUse50DaysAgoState90 = await createConversation({
      userId: user90.id,
      createdDaysAgo: 60,
      messages: [{ createdDaysAgo: 50 }],
    });
    const lastUse50DaysAgoState30 = await createConversation({
      userId: user30.id,
      createdDaysAgo: 60,
      messages: [{ createdDaysAgo: 50 }],
    });
    const lastUse20DaysAgoState30 = await createConversation({
      userId: user30.id,
      createdDaysAgo: 60,
      messages: [{ createdDaysAgo: 50 }, { createdDaysAgo: 20 }],
    });
    // Users without a federal state have no retention period
    const withoutFederalState = await createConversation({
      userId: userWithoutState.id,
      createdDaysAgo: 1,
      messages: [{ createdDaysAgo: 1 }],
    });

    await dbDeleteOutdatedConversations();

    const expectedKept = [
      oldWithRecentMessage,
      recentWithoutMessages,
      failedRegeneration,
      lastUse50DaysAgoState90,
      lastUse20DaysAgoState30,
    ];
    const expectedDeleted = [
      oldWithOldMessages,
      oldWithoutMessages,
      renamed,
      lastUse50DaysAgoState30,
      withoutFederalState,
    ];

    for (const id of expectedKept) {
      expect((await getConversation(id))?.deletedAt, `chat ${id} should be kept`).toBeNull();
    }
    for (const id of expectedDeleted) {
      expect((await getConversation(id))?.deletedAt, `chat ${id} should be deleted`).toBeInstanceOf(
        Date,
      );
    }

    // AC-12: the content of the messages of deleted chats is removed
    const contentsOfDeleted = await db
      .select({ content: conversationMessageTable.content })
      .from(conversationMessageTable)
      .where(inArray(conversationMessageTable.conversationId, expectedDeleted));
    expect(contentsOfDeleted.length).toBeGreaterThan(0);
    expect(contentsOfDeleted.every((message) => message.content === '')).toBe(true);

    // Messages of kept chats stay untouched
    const contentsOfKept = await db
      .select({ content: conversationMessageTable.content })
      .from(conversationMessageTable)
      .where(inArray(conversationMessageTable.conversationId, [oldWithRecentMessage]));
    expect(contentsOfKept.every((message) => message.content === 'E2E content')).toBe(true);
  });
});
