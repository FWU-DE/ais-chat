import path from 'node:path';

import type { Page } from '@playwright/test';
import { dbGetAllFileIdByConversationId } from '@shared/db/functions/files';
import { getImageModelsWithDefault } from '@shared/image-generation/image-generation-service';

import { expect, test } from '../../fixtures/test';
import { deleteChat, expectAiActivityStep, regenerateMessage, sendMessage } from '../../utils/chat';
import {
  displayedImage,
  readCopiedReply,
  readDownload,
  readWordImages,
} from '../../utils/chat-images';
import { AUTH_FILES, E2E_FEDERAL_STATE, MOCK_LLM_COMMANDS } from '../../utils/const';

test.use({ storageState: AUTH_FILES.teacher });

test.beforeAll(async () => {
  const { defaultImageModel } = await getImageModelsWithDefault(E2E_FEDERAL_STATE);
  expect(
    defaultImageModel?.name,
    'Chat image tests require the solid-color mock. Set the default image model to Mock LLM (Image).',
  ).toBe('mock-image');
});

async function generateImageInChat(page: Page) {
  await page.goto('/');
  const prompt = 'Erstelle ein Bild eines herbstlichen Waldes.';
  await sendMessage(page, `${MOCK_LLM_COMMANDS.CALL_TOOL('generate_image', { prompt })} ${prompt}`);
  const answer = page.getByLabel('assistant message 1');
  await expect(answer.getByRole('img', { name: 'Generiertes Bild' })).toBeVisible({
    timeout: 30_000,
  });
  return answer;
}

test(
  'keeps the original label choice on regeneration and resets it on reload',
  { tag: '@smoke' },
  async ({ page }) => {
    const answer = await generateImageInChat(page);
    const image = answer.getByRole('img', { name: 'Generiertes Bild' });
    const trigger = answer.getByRole('button', { name: 'Bild im Vollbild öffnen' });
    const dialog = page.getByRole('dialog', { name: 'Bild im Vollbild' });
    const toggle = dialog.getByRole('switch', { name: 'KI-Kennzeichnung' });
    await image.click();
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toBeEnabled();
    const unmarked = await displayedImage(dialog.getByRole('img', { name: 'Generiertes Bild' }));
    expect(unmarked.labeled).toBe(false);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    expect(await displayedImage(image)).toEqual(unmarked);

    const conversationId = path.basename(page.url());
    const getImageIds = async () =>
      (await dbGetAllFileIdByConversationId(conversationId)).map((file) => file.id);
    const original = await getImageIds();
    expect(original).toHaveLength(1);
    await sendMessage(
      page,
      MOCK_LLM_COMMANDS.CALL_TOOL('generate_image', {
        prompt: 'Mach das Bild schwarz-weiß.',
        referenceFileIds: original,
      }),
    );
    const editedAnswer = page.getByLabel('assistant message 2');
    const editedImage = editedAnswer.getByRole('img', { name: 'Generiertes Bild' });
    expect((await displayedImage(editedImage)).labeled).toBe(true);
    const afterEdit = await getImageIds();
    expect(afterEdit).toHaveLength(2);

    await regenerateMessage(page);
    expect((await displayedImage(editedImage)).labeled).toBe(true);
    expect(await displayedImage(image)).toEqual(unmarked);
    const afterRegenerate = await getImageIds();
    expect(afterRegenerate).toHaveLength(2);
    expect(afterRegenerate[0]).toBe(original[0]);
    expect(afterRegenerate[1]).not.toBe(afterEdit[1]);

    await page.reload();
    await expectAiActivityStep(page, 'generate_image', 1);
    expect(await displayedImage(image)).toEqual({ ...unmarked, labeled: true });
    expect((await displayedImage(editedImage)).labeled).toBe(true);
    await trigger.press('Enter');
    await expect(toggle).toBeChecked();
    await dialog.getByRole('button', { name: 'Schließen' }).click();
    await deleteChat(page, conversationId);
  },
);

test(
  'applies each AI label to repeated images in the chat, copied reply and both Word downloads',
  { tag: '@smoke' },
  async ({ page, browserName }) => {
    const first = await generateImageInChat(page);
    const conversationId = path.basename(page.url());
    await sendMessage(page, MOCK_LLM_COMMANDS.CALL_TOOL('generate_image', { prompt: 'Ein See' }));
    const second = page.getByLabel('assistant message 2');
    const files = await dbGetAllFileIdByConversationId(conversationId);
    expect(files).toHaveLength(2);
    // The mock model echoes Markdown, so the third reply can compare the same two files.
    await sendMessage(
      page,
      `Vergleich\n\n![Wald](attachment://${files[0]!.id})\n\n![See](attachment://${files[1]!.id})\n\nEnde`,
    );
    const comparison = page.getByLabel('assistant message 3');
    const original = first.getByRole('img', { name: 'Generiertes Bild' });
    const forestImage = await displayedImage(original);
    const lakeImage = await displayedImage(second.getByRole('img', { name: 'Generiertes Bild' }));
    expect(forestImage.labeled).toBe(true);
    expect(lakeImage.labeled).toBe(true);
    const dialog = page.getByRole('dialog', { name: 'Bild im Vollbild' });
    const toggle = dialog.getByRole('switch', { name: 'KI-Kennzeichnung' });
    const replyWord = comparison.getByRole('button', {
      name: 'Nachricht als Word-Datei herunterladen',
    });
    const chatWord = page.getByRole('button', { name: 'Konversation herunterladen', exact: true });

    for (const labeled of [false, true]) {
      await comparison.getByRole('img', { name: 'Wald' }).click();
      await expect(toggle).toBeChecked({ checked: !labeled });
      await toggle.click();
      await expect(toggle).toBeChecked({ checked: labeled });
      await page.keyboard.press('Escape');
      const expected = { ...forestImage, labeled };
      expect(await displayedImage(original)).toEqual(expected);
      expect(await displayedImage(comparison.getByRole('img', { name: 'Wald' }))).toEqual(expected);
      expect(await displayedImage(comparison.getByRole('img', { name: 'See' }))).toEqual(lakeImage);

      // Playwright cannot grant clipboard-read in Firefox.
      if (browserName !== 'firefox') {
        await comparison.getByTestId('copy-to-clipboard').click();
        await expect(async () => {
          expect(await readCopiedReply(page)).toEqual({
            images: [expected, lakeImage],
            plain: 'Vergleich Ende',
          });
        }).toPass({ timeout: 5_000 });
      }
      const pair = [expected, lakeImage];
      expect(await readWordImages(replyWord)).toEqual(pair);
      expect(await readWordImages(chatWord)).toEqual([...pair, ...pair]);
    }
    await deleteChat(page, conversationId);
  },
);

for (const format of ['docx', 'pdf'] as const) {
  test(
    `embeds a stored chat image in a generated ${format} on the next turn`,
    { tag: '@smoke' },
    async ({ page }) => {
      const answer = await generateImageInChat(page);
      if (format === 'docx') {
        await answer.getByRole('button', { name: 'Bild im Vollbild öffnen' }).click();
        const toggle = page.getByRole('switch', { name: 'KI-Kennzeichnung' });
        await toggle.click();
        await expect(toggle).not.toBeChecked();
        await page.keyboard.press('Escape');
      }
      const conversationId = path.basename(page.url());
      const files = await dbGetAllFileIdByConversationId(conversationId);
      expect(files).toMatchObject([{ metadata: { generatedImage: true } }]);
      const image = files[0]!;

      await sendMessage(
        page,
        MOCK_LLM_COMMANDS.CALL_TOOL('generate_document', {
          format,
          title: 'Bildtest',
          content: `# Bildtest\n\n![Waldbild](attachment://${image.id})`,
        }),
      );
      const name = `Bildtest.${format}`;
      const button = page.getByRole('button', { name: `${name} herunterladen` });
      if (format === 'docx') {
        expect(await readWordImages(button)).toMatchObject([{ labeled: true }]);
      } else {
        const download = await readDownload(button);
        expect(download.name).toBe(name);
        const pdf = download.bytes.toString('latin1');
        expect(pdf).toMatch(/^%PDF-/);
        // Chromium writes the image as a PDF image object and preserves its alt text in the tagged PDF.
        expect(pdf).toMatch(/\/Subtype\s*\/Image\b/);
        expect(pdf).toContain('/Alt (Waldbild)');
      }
      await deleteChat(page, conversationId);
    },
  );
}
