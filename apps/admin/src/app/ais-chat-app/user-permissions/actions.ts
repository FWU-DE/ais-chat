'use server';

import { runServerAction } from '@shared/actions/run-server-action';
import type {
  UserPermissionsEditableFields,
  UserPermissionsEditor,
} from '@shared/user-permissions/user-permission';
import {
  createUserPermissionEntry,
  deleteUserPermissionEntry,
  getUserPermissionEntries,
  getUserPermissionEntry,
  lookupUserForPermissions,
  updateUserPermissionEntry,
} from '@shared/user-permissions/user-permission-service';

import { requireAdminAuth, type ValidatedSession } from '@/auth/requireAdminAuth';

function getEditor(session: ValidatedSession): UserPermissionsEditor {
  return {
    id: session.user.id,
    name: session.displayName ?? session.user.email ?? session.user.name,
  };
}

export async function getUserPermissionEntriesAction() {
  await requireAdminAuth();

  return runServerAction('getUserPermissionEntries', getUserPermissionEntries)();
}

export async function getUserPermissionEntryAction(userId: string) {
  await requireAdminAuth();

  return runServerAction('getUserPermissionEntry', getUserPermissionEntry)(userId);
}

export async function lookupUserForPermissionsAction(userId: string) {
  await requireAdminAuth();

  return runServerAction('lookupUserForPermissions', lookupUserForPermissions)(userId);
}

export async function createUserPermissionEntryAction(
  userId: string,
  input: UserPermissionsEditableFields,
) {
  const session = await requireAdminAuth();

  return runServerAction('createUserPermissionEntry', createUserPermissionEntry)(
    userId,
    input,
    getEditor(session),
  );
}

export async function updateUserPermissionEntryAction(
  userId: string,
  input: UserPermissionsEditableFields,
) {
  const session = await requireAdminAuth();

  return runServerAction('updateUserPermissionEntry', updateUserPermissionEntry)(
    userId,
    input,
    getEditor(session),
  );
}

export async function deleteUserPermissionEntryAction(userId: string) {
  await requireAdminAuth();

  return runServerAction('deleteUserPermissionEntry', deleteUserPermissionEntry)(userId);
}
