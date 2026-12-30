import { and, eq, inArray, sql } from 'drizzle-orm';

import { deleteFilesFromS3 } from '../../s3';
import { db } from '..';
import {
  ConversationMessageFileMappingTable,
  conversationMessageTable,
  conversationTable,
  fileTable,
  sharedCharacter,
  sharedLearningScenarioTable,
} from '../schema';

export async function dbDeleteConversationByIdAndUserId({
  conversationId,
  userId,
}: {
  conversationId: string;
  userId: string;
}) {
  return await db.transaction(async (tx) => {
    await tx
      .update(conversationMessageTable)
      .set({ content: ' ', deletedAt: new Date() })
      .where(eq(conversationMessageTable.conversationId, conversationId));
    const deletedConversation = (
      await tx
        .update(conversationTable)
        .set({ name: ' ', deletedAt: new Date() })
        .where(and(eq(conversationTable.id, conversationId), eq(conversationTable.userId, userId)))
        .returning()
    )[0];

    if (deletedConversation === undefined) {
      throw new Error('Could not delete the conversation');
    }

    const filesToDelete = Array.from(
      new Set(
        (
          await tx
            .select({ fileId: ConversationMessageFileMappingTable.fileId })
            .from(ConversationMessageFileMappingTable)
            .where(eq(ConversationMessageFileMappingTable.conversationId, conversationId))
        ).map((f) => f.fileId),
      ),
    );
    await deleteFilesFromS3(filesToDelete);
    await tx
      .delete(ConversationMessageFileMappingTable)
      .where(inArray(ConversationMessageFileMappingTable.fileId, filesToDelete));
    await tx.delete(fileTable).where(inArray(fileTable.id, filesToDelete));

    return deletedConversation;
  });
}

/**
 * Deletes conversations whose last use is older than the retention period of the user's federal state.
 * The last use is the creation time of the latest message, or the creation time of the conversation
 * if it has no messages. Soft-deleted messages (e.g. of a regenerated answer) still count, so a failed
 * regeneration does not shorten the retention period. Users without a federal state have no retention period.
 */
export async function dbDeleteOutdatedConversations() {
  const query = sql`
WITH updated_conversations AS (
  UPDATE conversation c
  SET deleted_at = CURRENT_TIMESTAMP
  FROM user_entity u
  LEFT JOIN federal_state fs ON u.federal_state_id = fs.id
  WHERE c.user_id = u.id
    AND c.deleted_at IS NULL
    AND (
      u.federal_state_id IS NULL
      OR (
        c.created_at < CURRENT_TIMESTAMP - (fs.chat_storage_time * INTERVAL '1 day')
        AND NOT EXISTS (
          SELECT 1
          FROM conversation_message last_use
          WHERE last_use.conversation_id = c.id
            AND last_use.created_at >= CURRENT_TIMESTAMP - (fs.chat_storage_time * INTERVAL '1 day')
        )
      )
    )
  RETURNING c.id
),
updated_messages AS (
  UPDATE conversation_message cm
  SET content = ''
  FROM updated_conversations uc
  WHERE cm.conversation_id = uc.id
  RETURNING cm.id
)
SELECT
  (SELECT COUNT(*) FROM updated_conversations) AS conversations_deleted,
  (SELECT COUNT(*) FROM updated_messages) AS messages_emptied;`;

  const result = await db.execute(query);

  const deletedCount = Number(result.rows[0]?.['conversations_deleted']);
  return deletedCount;
}

/**
 * @returns true if the invite code exists in either the sharedCharacter or sharedLearningScenario table
 * or sharedLearningScenarioTable, false otherwise.
 */
export async function dbDoesInviteCodeExist(inviteCode: string) {
  const result = await db
    .select({ inviteCode: sharedCharacter.inviteCode })
    .from(sharedCharacter)
    .where(eq(sharedCharacter.inviteCode, inviteCode))
    .union(
      db
        .select({ inviteCode: sharedLearningScenarioTable.inviteCode })
        .from(sharedLearningScenarioTable)
        .where(eq(sharedLearningScenarioTable.inviteCode, inviteCode)),
    );
  return result.length > 0;
}
