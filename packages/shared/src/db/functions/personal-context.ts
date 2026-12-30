import { and, desc, eq, gte, inArray, isNull, ne, or, sql } from 'drizzle-orm';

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
 *
 * Only the chats that fit into `characterBudget` are loaded, newest first. The newest chat is
 * always loaded, even if it alone exceeds the budget, so the caller can cut it. The sizes are read
 * first without the message bodies, so chats beyond the budget are never loaded.
 */
export async function dbGetUserMessagesForPersonalContext({
  userId,
  startedAfter,
  characterBudget,
}: {
  userId: string;
  startedAfter: Date;
  characterBudget: number;
}): Promise<PersonalContextSourceConversation[]> {
  const sizes = await db
    .select({
      conversationId: conversationTable.id,
      createdAt: conversationTable.createdAt,
      characterCount: sql<number>`sum(char_length(${conversationMessageTable.content}))`.mapWith(
        Number,
      ),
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
    .groupBy(conversationTable.id, conversationTable.createdAt)
    .orderBy(desc(conversationTable.createdAt), conversationTable.id);

  const selected: typeof sizes = [];
  let usedCharacters = 0;
  for (const size of sizes) {
    if (selected.length > 0 && usedCharacters + size.characterCount > characterBudget) break;
    selected.push(size);
    usedCharacters += size.characterCount;
  }
  if (selected.length === 0) {
    return [];
  }

  const messages = await db
    .select({
      conversationId: conversationMessageTable.conversationId,
      content: conversationMessageTable.content,
    })
    .from(conversationMessageTable)
    .where(
      and(
        inArray(
          conversationMessageTable.conversationId,
          selected.map((conversation) => conversation.conversationId),
        ),
        eq(conversationMessageTable.role, 'user'),
        isNull(conversationMessageTable.deletedAt),
      ),
    )
    .orderBy(conversationMessageTable.orderNumber);

  return groupByConversation(selected, messages);
}

function groupByConversation(
  selected: { conversationId: string; createdAt: Date }[],
  messages: { conversationId: string; content: string }[],
): PersonalContextSourceConversation[] {
  const conversations = new Map<string, PersonalContextSourceConversation>(
    selected.map(({ conversationId, createdAt }) => [
      conversationId,
      { conversationId, createdAt, userMessages: [] },
    ]),
  );
  for (const message of messages) {
    conversations.get(message.conversationId)?.userMessages.push(message.content);
  }
  return [...conversations.values()];
}
