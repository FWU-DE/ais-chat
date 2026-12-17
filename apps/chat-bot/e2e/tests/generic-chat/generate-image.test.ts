import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { Locator, Page } from '@playwright/test';
import { dbGetAllFileIdByConversationId } from '@shared/db/functions/files';
import JSZip from 'jszip';

import { expect, test } from '../../fixtures/test';
import { deleteChat, expectAiActivityStep, regenerateMessage, sendMessage } from '../../utils/chat';
import { AUTH_FILES, MOCK_LLM_COMMANDS } from '../../utils/const';

test.use({ storageState: AUTH_FILES.teacher });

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
  'shows the generated image and AI activity after reload, then replaces only the edited image on regeneration',
  { tag: '@smoke' },
  async ({ page }) => {
    const answer = await generateImageInChat(page);
    await page.reload();
    await expect(answer.getByRole('img', { name: 'Generiertes Bild' })).toBeVisible({
      timeout: 30_000,
    });
    await expectAiActivityStep(page, 'generate_image', 1);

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
    await expect(editedAnswer.getByRole('img', { name: 'Generiertes Bild' })).toBeVisible();
    const afterEdit = await getImageIds();
    expect(afterEdit).toHaveLength(2);

    await regenerateMessage(page);
    await expect(editedAnswer.getByRole('img', { name: 'Generiertes Bild' })).toBeVisible();
    const afterRegenerate = await getImageIds();
    expect(afterRegenerate).toHaveLength(2);
    expect(afterRegenerate[0]).toBe(original[0]);
    expect(afterRegenerate[1]).not.toBe(afterEdit[1]);
    await deleteChat(page, conversationId);
  },
);

async function readDownload(page: Page, button: Locator) {
  const downloading = page.waitForEvent('download');
  await button.click();
  const download = await downloading;
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

async function expectWordDownloadWithImage(page: Page, button: Locator) {
  const { name, bytes } = await readDownload(page, button);
  expect(name).toMatch(/\.docx$/);

  const zip = await JSZip.loadAsync(bytes);
  expect(zip.file(/^word\/media\/[^/]+\.png$/)).toHaveLength(1);
  expect(await zip.file('word/document.xml')?.async('text')).toContain('<w:drawing>');
}

test(
  'copies the image as HTML and only the surrounding text as plain text',
  { tag: '@smoke' },
  async ({ page, context, browserName }) => {
    test.skip(browserName === 'firefox', 'Playwright cannot grant clipboard-read in Firefox');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const answer = await generateImageInChat(page);

    await answer.getByTestId('copy-to-clipboard').click();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const [item] = await navigator.clipboard.read();
          if (!item?.types.includes('text/html')) return null;
          const html = await (await item.getType('text/html')).text();
          const plain = await (await item.getType('text/plain')).text();
          const document = new DOMParser().parseFromString(html, 'text/html');
          return {
            embeddedImages: document.querySelectorAll('img[src^="data:image/png;base64,"]').length,
            plain: plain.replace(/\s+/g, ' ').trim(),
          };
        }),
      )
      .toEqual({ embeddedImages: 1, plain: 'Hier ist das Bild. Soll ich etwas ändern?' });

    await deleteChat(page, path.basename(page.url()));
  },
);

test(
  'embeds the image in both the message and the conversation Word download',
  { tag: '@smoke' },
  async ({ page }) => {
    const answer = await generateImageInChat(page);
    await expectWordDownloadWithImage(
      page,
      answer.getByRole('button', { name: 'Nachricht als Word-Datei herunterladen' }),
    );
    await expectWordDownloadWithImage(
      page,
      page.getByRole('button', { name: 'Konversation herunterladen', exact: true }),
    );
    await deleteChat(page, path.basename(page.url()));
  },
);

for (const format of ['docx', 'pdf'] as const) {
  test(
    `embeds a stored chat image in a generated ${format} on the next turn`,
    { tag: '@smoke' },
    async ({ page }) => {
      await generateImageInChat(page);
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
        await expectWordDownloadWithImage(page, button);
      } else {
        const download = await readDownload(page, button);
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
