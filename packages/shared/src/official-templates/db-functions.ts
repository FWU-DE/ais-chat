import { db } from '@shared/db';
import {
  assistantTable,
  assistantTemplateMappingTable,
  characterTable,
  characterTemplateMappingTable,
  learningScenarioTable,
  learningScenarioTemplateMappingTable,
} from '@shared/db/schema';
import { PgTransactionObject } from '@shared/db/types';
import { EntityRef } from '@shared/entities/entity-types';
import { and, eq, inArray, sql } from 'drizzle-orm';

type DbOrTx = PgTransactionObject | typeof db;

export async function dbGetEntityTemplateFederalStateIds(entityRef: EntityRef): Promise<string[]> {
  const { entityType, entityId } = entityRef;
  let rows: { federalStateId: string }[];
  switch (entityType) {
    case 'assistant':
      rows = await db
        .select({ federalStateId: assistantTemplateMappingTable.federalStateId })
        .from(assistantTemplateMappingTable)
        .where(eq(assistantTemplateMappingTable.assistantId, entityId));
      break;
    case 'character':
      rows = await db
        .select({ federalStateId: characterTemplateMappingTable.federalStateId })
        .from(characterTemplateMappingTable)
        .where(eq(characterTemplateMappingTable.characterId, entityId));
      break;
    case 'learningScenario':
      rows = await db
        .select({ federalStateId: learningScenarioTemplateMappingTable.federalStateId })
        .from(learningScenarioTemplateMappingTable)
        .where(eq(learningScenarioTemplateMappingTable.learningScenarioId, entityId));
      break;
  }
  return rows.map((row) => row.federalStateId);
}

// Sharing changes are not content changes, so updatedAt is kept as is.
export async function dbSetEntityIsGlobal(
  entityRef: EntityRef,
  isGlobal: boolean,
  tx: DbOrTx,
): Promise<void> {
  const { entityType, entityId } = entityRef;
  switch (entityType) {
    case 'assistant':
      await tx
        .update(assistantTable)
        .set({ isGlobal, updatedAt: sql`${assistantTable.updatedAt}` })
        .where(eq(assistantTable.id, entityId));
      return;
    case 'character':
      await tx
        .update(characterTable)
        .set({ isGlobal, updatedAt: sql`${characterTable.updatedAt}` })
        .where(eq(characterTable.id, entityId));
      return;
    case 'learningScenario':
      await tx
        .update(learningScenarioTable)
        .set({ isGlobal, updatedAt: sql`${learningScenarioTable.updatedAt}` })
        .where(eq(learningScenarioTable.id, entityId));
      return;
  }
}

/**
 * Replaces all template mappings of an entity with the given federal states.
 */
export async function dbReplaceEntityTemplateMappings(
  entityRef: EntityRef,
  federalStateIds: string[],
  tx: DbOrTx,
): Promise<void> {
  const { entityType, entityId } = entityRef;
  switch (entityType) {
    case 'assistant':
      await tx
        .delete(assistantTemplateMappingTable)
        .where(eq(assistantTemplateMappingTable.assistantId, entityId));
      if (federalStateIds.length > 0) {
        await tx
          .insert(assistantTemplateMappingTable)
          .values(
            federalStateIds.map((federalStateId) => ({ assistantId: entityId, federalStateId })),
          );
      }
      return;
    case 'character':
      await tx
        .delete(characterTemplateMappingTable)
        .where(eq(characterTemplateMappingTable.characterId, entityId));
      if (federalStateIds.length > 0) {
        await tx
          .insert(characterTemplateMappingTable)
          .values(
            federalStateIds.map((federalStateId) => ({ characterId: entityId, federalStateId })),
          );
      }
      return;
    case 'learningScenario':
      await tx
        .delete(learningScenarioTemplateMappingTable)
        .where(eq(learningScenarioTemplateMappingTable.learningScenarioId, entityId));
      if (federalStateIds.length > 0) {
        await tx.insert(learningScenarioTemplateMappingTable).values(
          federalStateIds.map((federalStateId) => ({
            learningScenarioId: entityId,
            federalStateId,
          })),
        );
      }
      return;
  }
}

/**
 * Unpublishes all official entities owned by the user and removes their template mappings.
 */
export async function dbUnpublishOfficialEntitiesByUser(
  userId: string,
  tx: PgTransactionObject,
): Promise<void> {
  const assistants = await tx
    .update(assistantTable)
    .set({ isGlobal: false, updatedAt: sql`${assistantTable.updatedAt}` })
    .where(and(eq(assistantTable.userId, userId), eq(assistantTable.isGlobal, true)))
    .returning({ id: assistantTable.id });
  if (assistants.length > 0) {
    await tx.delete(assistantTemplateMappingTable).where(
      inArray(
        assistantTemplateMappingTable.assistantId,
        assistants.map((a) => a.id),
      ),
    );
  }

  const characters = await tx
    .update(characterTable)
    .set({ isGlobal: false, updatedAt: sql`${characterTable.updatedAt}` })
    .where(and(eq(characterTable.userId, userId), eq(characterTable.isGlobal, true)))
    .returning({ id: characterTable.id });
  if (characters.length > 0) {
    await tx.delete(characterTemplateMappingTable).where(
      inArray(
        characterTemplateMappingTable.characterId,
        characters.map((c) => c.id),
      ),
    );
  }

  const learningScenarios = await tx
    .update(learningScenarioTable)
    .set({ isGlobal: false, updatedAt: sql`${learningScenarioTable.updatedAt}` })
    .where(and(eq(learningScenarioTable.userId, userId), eq(learningScenarioTable.isGlobal, true)))
    .returning({ id: learningScenarioTable.id });
  if (learningScenarios.length > 0) {
    await tx.delete(learningScenarioTemplateMappingTable).where(
      inArray(
        learningScenarioTemplateMappingTable.learningScenarioId,
        learningScenarios.map((l) => l.id),
      ),
    );
  }
}
