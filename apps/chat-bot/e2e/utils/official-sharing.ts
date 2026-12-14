import { expect, Page } from '@playwright/test';
import { db } from '@shared/db';
import { assistantTable, userPermissionsTable } from '@shared/db/schema';
import { eq } from 'drizzle-orm';

/**
 * Returns the owner id of the assistant currently open in the editor.
 */
export async function getAssistantOwnerIdFromEditor(page: Page): Promise<string> {
  const assistantId = page.url().split('/assistants/editor/')[1]?.split(/[/?#]/)[0];
  if (!assistantId) throw new Error('Not on an assistant editor page');
  const [assistant] = await db
    .select({ userId: assistantTable.userId })
    .from(assistantTable)
    .where(eq(assistantTable.id, assistantId));
  if (!assistant?.userId) throw new Error('Assistant owner not found');
  return assistant.userId;
}

type UserPermissionsRow = typeof userPermissionsTable.$inferSelect;

/**
 * Reads the permissions row of a user so a test can restore it afterwards.
 */
export async function getUserPermissionsRow(
  userId: string,
): Promise<UserPermissionsRow | undefined> {
  const [row] = await db
    .select()
    .from(userPermissionsTable)
    .where(eq(userPermissionsTable.userId, userId));
  return row;
}

/**
 * Restores a row read with getUserPermissionsRow; removes the row if there was none.
 */
export async function restoreUserPermissionsRow(
  userId: string,
  row: UserPermissionsRow | undefined,
) {
  await db.delete(userPermissionsTable).where(eq(userPermissionsTable.userId, userId));
  if (row) {
    await db.insert(userPermissionsTable).values(row);
  }
}

/**
 * Grants or revokes the createOfficialTemplates permission directly in the database.
 */
export async function setCreateOfficialTemplatesPermission(userId: string, granted: boolean) {
  if (!granted) {
    await db.delete(userPermissionsTable).where(eq(userPermissionsTable.userId, userId));
    return;
  }
  await db
    .insert(userPermissionsTable)
    .values({
      userId,
      permissions: { createOfficialTemplates: true },
      createdBy: userId,
      createdByName: 'e2e',
      updatedBy: userId,
      updatedByName: 'e2e',
    })
    .onConflictDoUpdate({
      target: userPermissionsTable.userId,
      set: { permissions: { createOfficialTemplates: true } },
    });
}

/**
 * Clicks the "Offiziell teilen" checkbox once the editor is hydrated and the server action was sent.
 */
export async function toggleOfficialSharing(page: Page) {
  const checkbox = page.getByTestId('official-sharing-checkbox');
  // A click before hydration is ignored, so retry until the server action is sent.
  await expect(async () => {
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 2_000 }),
      checkbox.click({ timeout: 2_000 }),
    ]);
  }).toPass({ timeout: 15_000 });
}

/**
 * Enables "Offiziell teilen" and selects the given federal states in the dropdown.
 */
export async function shareOfficially(page: Page, federalStateLabels: string[]) {
  await toggleOfficialSharing(page);
  await expect(page.getByTestId('official-sharing-checkbox')).toBeChecked();

  await page.getByTestId('official-federal-states-select').click();
  for (const label of federalStateLabels) {
    await page.getByRole('menuitemcheckbox', { name: label }).click();
  }
  await page.keyboard.press('Escape');
}
