import { expect, type Page, test } from '@playwright/test';

import { sendMessage } from '../../utils/chat';
import { AUTH_FILES, MOCK_LLM_COMMANDS } from '../../utils/const';

test.use({ storageState: AUTH_FILES.teacherWithSettings });

async function openPersonalContext(page: Page) {
  const dialog = await openSettings(page);
  await dialog.getByRole('button', { name: 'Persönlicher Kontext' }).click();
  return dialog;
}

async function setPersonalContext(
  page: Page,
  { enabled, content }: { enabled: boolean; content?: string },
) {
  const dialog = await openPersonalContext(page);
  if (content !== undefined) {
    const contentInput = dialog.getByRole('textbox', {
      name: 'Persönliche Informationen und Präferenzen',
    });
    await contentInput.fill(content);
    await contentInput.blur();
    await expect(dialog.getByTestId('autosave-saved')).toBeVisible();
  }
  await dialog.getByRole('switch', { name: 'Persönlicher Kontext' }).setChecked(enabled);
  await expect(dialog.getByTestId('autosave-saved')).toBeVisible();
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(dialog).toBeHidden();
}

async function openSettings(page: Page) {
  await page.getByTestId('profile-dropdown').click();
  await page.getByRole('menuitem', { name: 'Einstellungen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Einstellungen' });
  await expect(dialog).toBeVisible();
  return dialog;
}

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
    await speechOnlySwitch.setChecked(expectedSpeechOnly);
    await expect(dialog.getByTestId('autosave-saved')).toBeVisible();

    await dialog.getByRole('button', { name: 'Persönlicher Kontext' }).click();
    const contextSwitch = dialog.getByRole('switch', { name: 'Persönlicher Kontext' });
    const expectedEnabled = !(await contextSwitch.isChecked());
    await contextSwitch.setChecked(expectedEnabled);
    await expect(dialog.getByTestId('autosave-saved')).toBeVisible();

    const contentInput = dialog.getByRole('textbox', {
      name: 'Persönliche Informationen und Präferenzen',
    });
    await contentInput.fill(content);
    await contentInput.blur();
    await expect(dialog.getByTestId('autosave-saved')).toBeVisible();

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
      reopenedDialog.getByRole('textbox', { name: 'Persönliche Informationen und Präferenzen' }),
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
    await generalDialog
      .getByRole('switch', { name: 'Antworten im Chat primär als Audio' })
      .setChecked(false);
    await expect(generalDialog.getByTestId('autosave-saved')).toBeVisible();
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
      name: 'Persönliche Informationen und Präferenzen',
    });
    const contextSwitch = dialog.getByRole('switch', { name: 'Persönlicher Kontext' });
    const isEnabledBefore = await contextSwitch.getAttribute('aria-checked');
    await contentInput.fill('- Ich unterrichte an einer Realschule');
    await contentInput.blur();
    await expect(dialog.getByTestId('autosave-saved')).toBeVisible();

    const generateButton = dialog.getByRole('button', { name: 'Kontext generieren' });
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
    await expect(dialog.getByTestId('autosave-saved')).toBeVisible();

    await page.reload();
    const reopenedDialog = await openPersonalContext(page);
    await expect(
      reopenedDialog.getByRole('textbox', { name: 'Persönliche Informationen und Präferenzen' }),
    ).toHaveValue(generated);
  },
);
