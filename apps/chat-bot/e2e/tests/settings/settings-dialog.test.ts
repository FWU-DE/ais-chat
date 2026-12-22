import { expect, type Locator, type Page, test } from '@playwright/test';

import { sendMessage } from '../../utils/chat';
import { AUTH_FILES, MOCK_LLM_COMMANDS } from '../../utils/const';

// All tests change the settings of the same account, so they run one after another. Other test
// files must not use `teacherWithSettings`.
test.use({ storageState: AUTH_FILES.teacherWithSettings });
test.describe.configure({ mode: 'serial' });

const PERSONAL_CONTEXT_TEXTBOX = 'Persönliche Informationen und Präferenzen';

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

async function openSettings(page: Page) {
  await page.getByTestId('profile-dropdown').click();
  await page.getByRole('menuitem', { name: 'Einstellungen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Einstellungen' });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function openPersonalContext(page: Page) {
  const dialog = await openSettings(page);
  await dialog.getByRole('button', { name: 'Persönlicher Kontext' }).click();
  return dialog;
}

async function setChecked(page: Page, control: Locator, checked: boolean) {
  if ((await control.getAttribute('aria-checked')) === String(checked)) return;
  await waitForSettingsSave(page, () => control.setChecked(checked));
}

async function fillAndSave(page: Page, textbox: Locator, value: string) {
  await textbox.fill(value);
  await waitForSettingsSave(page, () => textbox.blur());
}

async function setPersonalContext(
  page: Page,
  { enabled, content }: { enabled: boolean; content?: string },
) {
  const dialog = await openPersonalContext(page);
  if (content !== undefined) {
    await fillAndSave(
      page,
      dialog.getByRole('textbox', { name: PERSONAL_CONTEXT_TEXTBOX }),
      content,
    );
  }
  await setChecked(page, dialog.getByRole('switch', { name: 'Persönlicher Kontext' }), enabled);
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(dialog).toBeHidden();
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

test(
  'saves the personal context automatically and keeps the general settings',
  { tag: '@smoke' },
  async ({ page }) => {
    const content = `- Ich unterrichte Mathe und Englisch (${Date.now()})`;
    await page.goto('/');

    const dialog = await openSettings(page);
    const speechOnlySwitch = dialog.getByRole('switch', {
      name: 'Antworten im Chat primär als Audio',
    });
    const expectedSpeechOnly = !(await speechOnlySwitch.isChecked());
    await setChecked(page, speechOnlySwitch, expectedSpeechOnly);

    await dialog.getByRole('button', { name: 'Persönlicher Kontext' }).click();
    const contextSwitch = dialog.getByRole('switch', { name: 'Persönlicher Kontext' });
    const expectedEnabled = !(await contextSwitch.isChecked());
    await setChecked(page, contextSwitch, expectedEnabled);

    const contentInput = dialog.getByRole('textbox', {
      name: PERSONAL_CONTEXT_TEXTBOX,
    });
    await fillAndSave(page, contentInput, content);

    await page.reload();
    const reopenedDialog = await openSettings(page);
    await expect(
      reopenedDialog.getByRole('switch', { name: 'Antworten im Chat primär als Audio' }),
    ).toHaveAttribute('aria-checked', String(expectedSpeechOnly));

    await reopenedDialog.getByRole('button', { name: 'Persönlicher Kontext' }).click();
    await expect(
      reopenedDialog.getByRole('switch', { name: 'Persönlicher Kontext' }),
    ).toHaveAttribute('aria-checked', String(expectedEnabled));
    await expect(
      reopenedDialog.getByRole('textbox', { name: PERSONAL_CONTEXT_TEXTBOX }),
    ).toHaveValue(content);
  },
);

test(
  'uses the personal context in the general chat only while it is enabled',
  { tag: '@smoke' },
  async ({ page }) => {
    // A random word that only exists in the personal context. The mock LLM echoes the system
    // prompt; a real model answers the question from the personal context.
    const marker = `Kontextwort${Date.now()}`;
    const question = `${MOCK_LLM_COMMANDS.RETURN_SYSTEM_PROMPT} Wie lautet mein Lieblingswort? Antworte nur mit dem Wort.`;
    await page.goto('/');
    // The settings tests share this user; answers must be text, not audio.
    const generalDialog = await openSettings(page);
    await setChecked(
      page,
      generalDialog.getByRole('switch', { name: 'Antworten im Chat primär als Audio' }),
      false,
    );
    await generalDialog.getByRole('button', { name: 'Schließen' }).click();
    await expect(generalDialog).toBeHidden();
    await setPersonalContext(page, {
      enabled: true,
      content: `- Mein Lieblingswort ist ${marker}`,
    });

    await sendMessage(page, question);
    await expect(page.getByLabel(/^assistant message /).last()).toContainText(marker);

    // A new chat, so a real model can't read the word from the previous answer.
    await setPersonalContext(page, { enabled: false });
    await page.goto('/');
    await sendMessage(page, question);
    await expect(page.getByLabel(/^assistant message /).last()).not.toContainText(marker);
  },
);

test(
  'generates a personal context, replaces the text and saves it',
  { tag: '@smoke' },
  async ({ page }) => {
    // The teacher's own message in a general chat is part of the source for the generation.
    await page.goto('/');
    await sendMessage(page, 'Erstelle ein Arbeitsblatt zur Bruchrechnung für meine 6. Klasse.');

    const dialog = await openPersonalContext(page);
    const contentInput = dialog.getByRole('textbox', {
      name: PERSONAL_CONTEXT_TEXTBOX,
    });
    const contextSwitch = dialog.getByRole('switch', { name: 'Persönlicher Kontext' });
    const isEnabledBefore = await contextSwitch.getAttribute('aria-checked');
    await fillAndSave(page, contentInput, '- Ich unterrichte an einer Realschule');

    const generateButton = dialog.getByRole('button', { name: 'Kontext generieren' });
    // The generated text is saved by the autosave, so wait for that save as well.
    const generatedSaved = page.waitForResponse(
      (response) =>
        response.request().headers()['next-action'] !== undefined &&
        (response.request().postData() ?? '').includes('"settings"'),
    );
    await generateButton.click();
    await expect(generateButton).toBeDisabled();
    await expect(contentInput).toBeDisabled();

    await expect(
      page.getByText('Persönlicher Kontext wurde generiert', { exact: true }),
    ).toBeVisible({
      timeout: 80_000,
    });
    await expect(generateButton).toBeEnabled();
    await expect(contentInput).toBeEnabled();
    const generated = await contentInput.inputValue();
    expect(generated.trim().length).toBeGreaterThan(0);
    expect(generated).not.toBe('- Ich unterrichte an einer Realschule');
    // Generating doesn't change the context toggle.
    await expect(contextSwitch).toHaveAttribute('aria-checked', String(isEnabledBefore));
    expect((await generatedSaved).ok()).toBe(true);

    await page.reload();
    const reopenedDialog = await openPersonalContext(page);
    await expect(
      reopenedDialog.getByRole('textbox', { name: PERSONAL_CONTEXT_TEXTBOX }),
    ).toHaveValue(generated);
  },
);
