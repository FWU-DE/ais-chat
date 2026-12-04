import { db } from '@shared/db';
import { userPermissionsTable, userTable } from '@shared/db/schema';
import { PgTransactionObject } from '@shared/db/types';
import { InvalidArgumentError, NotFoundError } from '@shared/error';
import { dbUnpublishOfficialEntitiesByUser } from '@shared/official-templates/db-functions';
import { desc, eq, getTableColumns, sql } from 'drizzle-orm';
import z from 'zod';

import {
  type UserLookupResult,
  type UserPermissions,
  type UserPermissionsEditableFields,
  type UserPermissionsEditor,
  userPermissionsInsertSchema,
  userPermissionsSchema,
  userPermissionsUpdateSchema,
  type UserPermissionsWithUserInfoModel,
  userPermissionsWithUserInfoModel,
} from './user-permission';

function parseUserId(userId: string): string {
  const result = z.uuid().safeParse(userId.trim());
  if (!result.success) {
    throw new InvalidArgumentError('userId must be a valid UUID');
  }
  return result.data;
}

function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new InvalidArgumentError(z.prettifyError(result.error));
  }
  return result.data;
}

function selectEntries() {
  return db
    .select({
      ...getTableColumns(userPermissionsTable),
      isKnownUser: sql<boolean>`${userTable.id} is not null`,
      federalStateId: userTable.federalStateId,
    })
    .from(userPermissionsTable)
    .leftJoin(userTable, eq(userTable.id, userPermissionsTable.userId));
}

export async function getUserPermissionEntries(): Promise<UserPermissionsWithUserInfoModel[]> {
  const entries = await selectEntries().orderBy(desc(userPermissionsTable.updatedAt));
  return userPermissionsWithUserInfoModel.array().parse(entries);
}

export async function getUserPermissionEntry(
  userId: string,
): Promise<UserPermissionsWithUserInfoModel> {
  const [entry] = await selectEntries().where(eq(userPermissionsTable.userId, parseUserId(userId)));
  if (!entry) {
    throw new NotFoundError('User permissions entry not found');
  }
  return userPermissionsWithUserInfoModel.parse(entry);
}

export async function lookupUserForPermissions(userId: string): Promise<UserLookupResult> {
  const id = parseUserId(userId);
  const [[user], [entry]] = await Promise.all([
    db
      .select({ federalStateId: userTable.federalStateId })
      .from(userTable)
      .where(eq(userTable.id, id)),
    db
      .select({ userId: userPermissionsTable.userId })
      .from(userPermissionsTable)
      .where(eq(userPermissionsTable.userId, id)),
  ]);

  return {
    isKnownUser: !!user,
    federalStateId: user?.federalStateId ?? null,
    hasPermissionsEntry: !!entry,
  };
}

export async function createUserPermissionEntry(
  userId: string,
  input: UserPermissionsEditableFields,
  editor: UserPermissionsEditor,
): Promise<void> {
  const values = parseOrThrow(userPermissionsInsertSchema, {
    userId: userId.trim(),
    permissions: input.permissions,
    note: input.note,
    createdBy: editor.id,
    createdByName: editor.name,
    updatedBy: editor.id,
    updatedByName: editor.name,
  });

  const created = await db
    .insert(userPermissionsTable)
    .values(values)
    .onConflictDoNothing()
    .returning({ userId: userPermissionsTable.userId });

  if (created.length === 0) {
    throw new InvalidArgumentError('User permissions entry already exists');
  }
}

// Lock order for official publishing: permission row first, then entity rows.
export async function updateUserPermissionEntry(
  userId: string,
  input: UserPermissionsEditableFields,
  editor: UserPermissionsEditor,
): Promise<void> {
  const { userId: id, ...values } = parseOrThrow(userPermissionsUpdateSchema, {
    userId: userId.trim(),
    permissions: input.permissions,
    note: input.note,
    updatedBy: editor.id,
    updatedByName: editor.name,
  });

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(userPermissionsTable)
      .set(values)
      .where(eq(userPermissionsTable.userId, id))
      .returning({ userId: userPermissionsTable.userId });

    if (updated.length === 0) {
      throw new NotFoundError('User permissions entry not found');
    }

    if (!values.permissions.createOfficialTemplates) {
      await dbUnpublishOfficialEntitiesByUser(id, tx);
    }
  });
}

export async function deleteUserPermissionEntry(userId: string): Promise<void> {
  const id = parseUserId(userId);
  await db.transaction(async (tx) => {
    const deleted = await tx
      .delete(userPermissionsTable)
      .where(eq(userPermissionsTable.userId, id))
      .returning({ userId: userPermissionsTable.userId });

    if (deleted.length === 0) {
      throw new NotFoundError('User permissions entry not found');
    }

    await dbUnpublishOfficialEntitiesByUser(id, tx);
  });
}

type GetUserPermissionsOptions =
  | { tx?: PgTransactionObject; lock?: false }
  // Share-locks the entry until commit, blocking concurrent updates and deletes.
  | { tx: PgTransactionObject; lock: true };

export async function getUserPermissions(
  userId: string,
  { tx, lock }: GetUserPermissionsOptions = {},
): Promise<UserPermissions> {
  const query = (tx ?? db)
    .select({ permissions: userPermissionsTable.permissions })
    .from(userPermissionsTable)
    .where(eq(userPermissionsTable.userId, userId));
  const [entry] = lock ? await query.for('share') : await query;

  return userPermissionsSchema.parse(entry?.permissions ?? {});
}
