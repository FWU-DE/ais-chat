import { expect, type Locator, type Page, test } from '@playwright/test';

import { AUTH_FILES } from '../../utils/const';

// All tests change the settings of the same account, so they run one after another. Other test
// files must not use `teacherWithSettings`.
test.use({ storageState: AUTH_FILES.teacherWithSettings });
test.describe.configure({ mode: 'serial' });

/**
 * Runs `action` and waits until the settings save it triggered has finished. The save status can
 * still show "Gespeichert" from an earlier save, so it is not enough to wait for it.
 */
async function waitForSettingsSave(page: Page, action: () => Promise<void>) {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.request().headers()['next-action'] !== undefined &&
      (response.request().postData() ?? '').includes('"settings"'),
  );
  await action();
  const response = await saved;
  expect(response.ok()).toBe(true);
}

async function setChecked(page: Page, control: Locator, checked: boolean) {
  if ((await control.getAttribute('aria-checked')) === String(checked)) return;
  await waitForSettingsSave(page, () => control.setChecked(checked));
}

test(
  'saves speech settings automatically without closing the dialog',
  { tag: '@smoke' },
  async ({ page }) => {
    await page.goto('/');

    await page.getByTestId('profile-dropdown').click();
    await page.getByRole('menuitem', { name: 'Einstellungen' }).click();

    const dialog = page.getByRole('dialog', { name: 'Einstellungen' });
    await expect(dialog).toBeVisible();

    const voiceSelect = dialog.getByRole('combobox', {
      name: 'Standardstimme der Sprachausgabe',
    });
    // Pick a voice other than the current one, so that selecting it triggers a save.
    const currentVoice = (await voiceSelect.innerText()).trim();
    await voiceSelect.click();
    const otherVoice = page.getByRole('option').filter({ hasNotText: currentVoice }).first();
    const selectedVoice = (await otherVoice.innerText()).trim();
    await waitForSettingsSave(page, () => otherVoice.click());

    const speechOnlySwitch = dialog.getByRole('switch', {
      name: 'Antworten im Chat primär als Audio',
    });
    const expectedSpeechOnly = !(await speechOnlySwitch.isChecked());
    await setChecked(page, speechOnlySwitch, expectedSpeechOnly);

    // Reload without closing the dialog, so only the autosave can have stored the settings.
    await page.reload();
    await page.getByTestId('profile-dropdown').click();
    await page.getByRole('menuitem', { name: 'Einstellungen' }).click();

    const reopenedDialog = page.getByRole('dialog', { name: 'Einstellungen' });
    await expect(reopenedDialog).toBeVisible();
    await expect(
      reopenedDialog.getByRole('combobox', { name: 'Standardstimme der Sprachausgabe' }),
    ).toHaveText(selectedVoice);
    const reopenedSpeechOnlySwitch = reopenedDialog.getByRole('switch', {
      name: 'Antworten im Chat primär als Audio',
    });
    await expect(reopenedSpeechOnlySwitch).toHaveAttribute(
      'aria-checked',
      String(expectedSpeechOnly),
    );
  },
);
