import { expect, test } from '@playwright/test';

import { AUTH_FILES } from '../../utils/const';

test.use({ storageState: AUTH_FILES.teacherWithSettings });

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
    await voiceSelect.click();
    const firstVoice = page.getByRole('option').first();
    const selectedVoice = await firstVoice.innerText();
    await firstVoice.click();

    const speechOnlySwitch = dialog.getByRole('switch', {
      name: 'Antworten im Chat primär als Audio',
    });
    const expectedSpeechOnly = !(await speechOnlySwitch.isChecked());
    await speechOnlySwitch.setChecked(expectedSpeechOnly);
    await expect(dialog.getByTestId('autosave-saved')).toBeVisible();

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
