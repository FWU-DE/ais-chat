import { and, eq, gt, lt, sql } from 'drizzle-orm';

import { db } from '..';
import { conversationTable, sharedChatConversationTable } from '../schema';

export type ImageGenerationQuota = {
  conversationId: string;
  shared: boolean;
  limit: number;
};

// Claim the slot in one statement. Parallel requests can see the same remaining
// allowance when building their tools, but only one can claim the last slot.
export async function reserveImageGeneration({
  conversationId,
  shared,
  limit,
}: ImageGenerationQuota) {
  const table = shared ? sharedChatConversationTable : conversationTable;
  const [reservation] = await db
    .update(table)
    .set({ imageGenerationCount: sql`${table.imageGenerationCount} + 1` })
    .where(and(eq(table.id, conversationId), lt(table.imageGenerationCount, limit)))
    .returning({ id: table.id });
  return reservation !== undefined;
}

export async function releaseImageGeneration({ conversationId, shared }: ImageGenerationQuota) {
  const table = shared ? sharedChatConversationTable : conversationTable;
  await db
    .update(table)
    .set({ imageGenerationCount: sql`${table.imageGenerationCount} - 1` })
    .where(and(eq(table.id, conversationId), gt(table.imageGenerationCount, 0)));
}
