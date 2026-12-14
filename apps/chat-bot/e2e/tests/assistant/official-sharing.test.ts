import { Page } from '@playwright/test';
import { nanoid } from 'nanoid';

import { expect, test } from '../../fixtures/test';
import {
  configureAssistant,
  createAssistant,
  deleteAssistantFromDetailPage,
} from '../../utils/assistant';
import { ADMIN_BASE_URL, AUTH_FILES, E2E_FEDERAL_STATE, EDITOR_AUTH_FILE } from '../../utils/const';
import {
  getAssistantOwnerIdFromEditor,
  getUserPermissionsRow,
  restoreUserPermissionsRow,
  setCreateOfficialTemplatesPermission,
  shareOfficially,
  toggleOfficialSharing,
} from '../../utils/official-sharing';
import { waitForDataTable } from '../../utils/utils';

test.use({ storageState: AUTH_FILES.teacher });

async function officialCards(page: Page, name: string) {
  await page.goto('/assistants');
  await page.waitForLoadState('networkidle');
  await page.getByTestId('filter-tab-official').click();
  await page.waitForLoadState('networkidle');
  return page.getByTestId('entity-card').filter({ hasText: name });
}

async function expectOfficialCardCount(page: Page, name: string, count: number) {
  await expect(async () => {
    await expect(await officialCards(page, name)).toHaveCount(count, { timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

async function expectOfficialCardVisible(page: Page, name: string) {
  await expect(async () => {
    const card = (await officialCards(page, name)).first();
    await expect(card).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

async function openTemplateInAdmin(adminPage: Page, ownerId: string, name: string) {
  await adminPage.goto(`/ais-chat-app/templates?userId=${ownerId}`);
  await waitForDataTable(adminPage, 'template-list-table');
  const row = adminPage.getByTestId('data-table-row').filter({ hasText: name });
  await expect(row).toHaveCount(1);
  return row;
}

async function setAdminMapping(adminPage: Page, mapped: boolean) {
  const checkbox = adminPage.getByRole('checkbox', { name: E2E_FEDERAL_STATE });
  await expect(checkbox).toBeVisible();
  if (mapped) {
    await checkbox.check();
  } else {
    await checkbox.uncheck();
  }
  await adminPage.getByRole('button', { name: 'Speichern' }).click();
  await expect(
    adminPage.getByText('Template-Zuordnungen erfolgreich aktualisiert.').first(),
  ).toBeVisible();
}

test(
  'official sharing works across chat-bot and admin',
  { tag: '@smoke' },
  async ({ page, browser }) => {
    const name = `Offiziell ${nanoid(8)}`;
    await createAssistant(page);
    await configureAssistant(page, { name });
    const editorUrl = page.url();
    const ownerId = await getAssistantOwnerIdFromEditor(page);
    const originalPermissions = await getUserPermissionsRow(ownerId);
    const otherContext = await browser.newContext({ storageState: AUTH_FILES.teacher2 });
    const otherPage = await otherContext.newPage();
    const adminContext = await browser.newContext({
      storageState: EDITOR_AUTH_FILE,
      baseURL: ADMIN_BASE_URL,
    });
    const adminPage = await adminContext.newPage();

    try {
      // Without the permission the option is not offered
      await restoreUserPermissionsRow(ownerId, undefined);
      await page.reload();
      await expect(page.getByTestId('official-sharing-checkbox')).toHaveCount(0);

      await setCreateOfficialTemplatesPermission(ownerId, true);
      await page.reload();
      await page.waitForLoadState('networkidle');

      await shareOfficially(page, [E2E_FEDERAL_STATE]);
      await page.waitForLoadState('networkidle');

      // Other teacher of the federal state sees the official template
      await expectOfficialCardVisible(otherPage, name);

      // Admin: template is listed for the owner with one assigned federal state
      const row = await openTemplateInAdmin(adminPage, ownerId, name);
      await expect(row.getByRole('cell').nth(4)).toHaveText(/^1\/\d+$/);
      await row.click();
      await adminPage.waitForURL('**/ais-chat-app/templates/assistant/**');
      await expect(adminPage.getByRole('checkbox', { name: E2E_FEDERAL_STATE })).toBeChecked();

      // Admin: removing the federal state hides the template from the other teacher
      await setAdminMapping(adminPage, false);
      await expectOfficialCardCount(otherPage, name, 0);

      // Admin: assigning it again makes it visible again
      await setAdminMapping(adminPage, true);
      await expectOfficialCardVisible(otherPage, name);

      // Author: unpublishing removes it from the admin list and from the other teacher
      await page.goto(editorUrl);
      await page.waitForLoadState('networkidle');
      await toggleOfficialSharing(page);
      await expect(page.getByTestId('official-sharing-checkbox')).not.toBeChecked();
      await expect(page.getByTestId('official-federal-states-select')).toHaveCount(0);

      await adminPage.goto(`/ais-chat-app/templates?userId=${ownerId}`);
      await waitForDataTable(adminPage, 'template-list-table');
      await expect(adminPage.getByTestId('data-table-row').filter({ hasText: name })).toHaveCount(
        0,
      );
      await expectOfficialCardCount(otherPage, name, 0);
    } finally {
      await otherContext.close();
      await adminContext.close();
      await restoreUserPermissionsRow(ownerId, originalPermissions);
      await page.goto(editorUrl);
      await deleteAssistantFromDetailPage(page);
    }
  },
);
