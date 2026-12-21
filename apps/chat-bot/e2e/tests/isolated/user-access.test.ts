import { db } from '@shared/db';
import { federalStateTable } from '@shared/db/schema';
import { eq } from 'drizzle-orm';

import { expect, test } from '../../fixtures/test';
import { E2E_FEDERAL_STATE } from '../../utils/const';
import { login } from '../../utils/login';

const featureToggleDefaults = {
  isStudentAccessEnabled: true,
  isCharacterEnabled: true,
  isCustomGptEnabled: true,
  isSharedChatEnabled: true,
  isShareTemplateWithSchoolEnabled: true,
  isImageGenerationEnabled: true,
  isPersonalContextEnabled: true,
};

test('login as student with students disabled', async ({ page }) => {
  await db
    .update(federalStateTable)
    .set({ featureToggles: { ...featureToggleDefaults, isStudentAccessEnabled: false } })
    .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));

  await login(page, 'student');

  await expect(page.getByText('Nutzung nicht möglich')).toBeVisible();

  await db
    .update(federalStateTable)
    .set({ featureToggles: { ...featureToggleDefaults, isStudentAccessEnabled: true } })
    .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));
});

test('login as student with students enabled', async ({ page }) => {
  await db
    .update(federalStateTable)
    .set({ featureToggles: { ...featureToggleDefaults, isStudentAccessEnabled: true } })
    .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));

  await login(page, 'student');

  await expect(page.getByTestId('chat-input')).toBeVisible();
  await expect(page.getByText('Nutzung nicht möglich')).not.toBeVisible();
});

test('login as teacher with certification required', async ({ page }) => {
  await db
    .update(federalStateTable)
    .set({ mandatoryCertificationTeacher: true })
    .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));

  await login(page, 'teacher2');

  await expect(page.getByText('Nutzung nicht möglich')).toBeVisible();

  await db
    .update(federalStateTable)
    .set({ mandatoryCertificationTeacher: null })
    .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));
});

test('login as certified teacher with certification required', async ({ page }) => {
  await db
    .update(federalStateTable)
    .set({ mandatoryCertificationTeacher: true })
    .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));

  await login(page, 'teacher');

  await expect(page.getByTestId('chat-input')).toBeVisible();
  await expect(page.getByText('Nutzung nicht möglich')).not.toBeVisible();

  await db
    .update(federalStateTable)
    .set({ mandatoryCertificationTeacher: null })
    .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));
});

test('login as teacher with certification not required', async ({ page }) => {
  await db
    .update(federalStateTable)
    .set({ mandatoryCertificationTeacher: null })
    .where(eq(federalStateTable.id, E2E_FEDERAL_STATE));

  await login(page, 'teacher');

  await expect(page.getByTestId('chat-input')).toBeVisible();
  await expect(page.getByText('Nutzung nicht möglich')).not.toBeVisible();
});
