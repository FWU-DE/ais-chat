import { and, desc, eq, gte, isNull, ne, or } from 'drizzle-orm';

import { db } from '..';
import { HELP_MODE_ASSISTANT_ID } from '../const';
import { conversationMessageTable, conversationTable } from '../schema';

export type PersonalContextSourceConversation = {
  conversationId: string;
  createdAt: Date;
  userMessages: string[];
};

/**
 * Returns the user's own messages from general chats and assistant chats that were started
 * after `startedAfter`, most recently started chat first. Chats with characters, learning
 * scenarios or the help assistant, image generation, deleted chats and messages, and all
 * messages that are not from the user are excluded.
 */
export async function dbGetUserMessagesForPersonalContext({
  userId,
  startedAfter,
}: {
  userId: string;
  startedAfter: Date;
}): Promise<PersonalContextSourceConversation[]> {
  const rows = await db
    .select({
      conversationId: conversationTable.id,
      createdAt: conversationTable.createdAt,
      content: conversationMessageTable.content,
    })
    .from(conversationTable)
    .innerJoin(
      conversationMessageTable,
      eq(conversationMessageTable.conversationId, conversationTable.id),
    )
    .where(
      and(
        eq(conversationTable.userId, userId),
        eq(conversationTable.type, 'chat'),
        gte(conversationTable.createdAt, startedAfter),
        isNull(conversationTable.deletedAt),
        isNull(conversationTable.characterId),
        isNull(conversationTable.learningScenarioId),
        or(
          isNull(conversationTable.assistantId),
          ne(conversationTable.assistantId, HELP_MODE_ASSISTANT_ID),
        ),
        eq(conversationMessageTable.role, 'user'),
        isNull(conversationMessageTable.deletedAt),
      ),
    )
    .orderBy(
      desc(conversationTable.createdAt),
      conversationTable.id,
      conversationMessageTable.orderNumber,
    );

  return groupByConversation(rows);
}

function groupByConversation(
  rows: { conversationId: string; createdAt: Date; content: string }[],
): PersonalContextSourceConversation[] {
  const conversations = new Map<string, PersonalContextSourceConversation>();
  for (const row of rows) {
    const conversation = conversations.get(row.conversationId) ?? {
      conversationId: row.conversationId,
      createdAt: row.createdAt,
      userMessages: [],
    };
    conversation.userMessages.push(row.content);
    conversations.set(row.conversationId, conversation);
  }
  return [...conversations.values()];
}
