import path from 'path';

import { SUPPORTED_FILE_EXTENSIONS } from '@/const';

import { expect, test } from '../../fixtures/test';
import { deleteChat, sendMessage, uploadFile } from '../../utils/chat';
import { AUTH_FILES, MOCK_LLM_COMMANDS } from '../../utils/const';
import { waitForChatHistory } from '../../utils/utils';

test.use({ storageState: AUTH_FILES.teacher });

test('opens a sent photo from chat history', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/');
  await waitForChatHistory(page);
  await uploadFile(page, './e2e/fixtures/file-upload/sample.jpg');
  const trigger = page.getByRole('button', { name: 'Bild im Vollbild öffnen' });
  await expect(trigger).toHaveCount(0);
  await sendMessage(page, 'Was zeigt das Foto?');
  await page.reload();
  await trigger.press('Space');
  const dialog = page.getByRole('dialog', { name: 'Bild im Vollbild' });
  await expect(dialog.getByRole('img', { name: 'sample.jpg' })).toBeVisible();
  await expect(dialog.getByRole('switch')).toHaveCount(0);
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Bild herunterladen' }).click();
  expect((await downloading).suggestedFilename()).toMatch(/\.jpe?g$/);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await deleteChat(page, path.basename(page.url()));
});

test(
  'should successfully upload a file and get response about its contents',
  { tag: '@smoke' },
  async ({ page }) => {
    await page.goto('/');

    await uploadFile(page, './e2e/fixtures/file-upload/Große Text Datei.txt');

    // Verify file upload was successful
    await expect(page.locator('form').getByRole('img').nth(1)).toBeVisible();

    // Send message about file contents
    await sendMessage(
      page,
      `${MOCK_LLM_COMMANDS.CALL_TOOL('retrieve_entire_file', { fileName: 'Große Text Datei.txt' })} Wie heißt die Hauptperson die in dieser Datei genannt wird?`,
    );

    // Verify the response contains the expected content
    const assistantMessage = page.getByLabel('assistant message 1');
    await expect(assistantMessage).toBeVisible();
    // 'Napoleon Bonaparte' is written in the uploaded file, which the mock LLM retrieves via tool call.
    await expect(assistantMessage).toContainText(/Napol[eé]on Bonaparte/i);

    // Clean up by deleting the conversation
    await deleteChat(page, path.basename(page.url()));
  },
);

for (const extension of SUPPORTED_FILE_EXTENSIONS) {
  test(`should successfully upload a ${extension} file`, async ({ page }) => {
    const file = `sample.${extension}`;

    await page.goto('/');
    await uploadFile(page, `./e2e/fixtures/file-upload/${file}`);

    // Verify file upload was successful
    await expect(page.locator('form').getByRole('img').nth(1)).toBeVisible();

    await sendMessage(page, `Was ist der Inhalt der Datei "${file}"?`);

    // Verify an assistant message is returned for this upload
    await expect(page.getByLabel('assistant message 1')).toBeVisible();

    // Clean up by deleting the conversation
    await deleteChat(page, path.basename(page.url()));
  });
}
