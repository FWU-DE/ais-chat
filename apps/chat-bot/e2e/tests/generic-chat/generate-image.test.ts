import fs from 'node:fs';

import path from 'path';

import { expect, test } from '../../fixtures/test';
import { deleteChat, expectAiActivityStep, sendMessage } from '../../utils/chat';
import { AUTH_FILES, MOCK_LLM_COMMANDS } from '../../utils/const';

test.use({ storageState: AUTH_FILES.teacher });

const PROMPT = 'Erstelle ein Bild eines herbstlichen Waldes.';

async function generateImageInChat(page: import('@playwright/test').Page) {
  await page.goto('/');
  await sendMessage(
    page,
    `${MOCK_LLM_COMMANDS.CALL_TOOL('generate_image', { prompt: PROMPT })} ${PROMPT}`,
  );
  const answer = page.getByLabel('assistant message 1');
  await expect(answer.getByRole('img', { name: 'Generiertes Bild' })).toBeVisible({
    timeout: 30000,
  });
  return answer;
}

test(
  'shows a generated image in the answer with the AI activity step, also after a reload',
  { tag: '@smoke' },
  async ({ page }) => {
    const answer = await generateImageInChat(page);
    await expectAiActivityStep(page, 'generate_image', 1);

    const conversationId = path.basename(page.url());
    await page.reload();
    await expect(answer.getByRole('img', { name: 'Generiertes Bild' })).toBeVisible({
      timeout: 30000,
    });

    await deleteChat(page, conversationId);
  },
);

test(
  'copies the generated image as rich content with the image embedded',
  { tag: '@smoke' },
  async ({ page, context, browserName }) => {
    test.skip(browserName === 'firefox', 'Playwright cannot grant clipboard-read in Firefox');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const answer = await generateImageInChat(page);

    await answer.getByTestId('copy-to-clipboard').click();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const items = await navigator.clipboard.read();
          const item = items.find((entry) => entry.types.includes('text/html'));
          return item ? await (await item.getType('text/html')).text() : '';
        }),
      )
      .toMatch(/<img[^>]+src="data:image\/png;base64,/);

    await deleteChat(page, path.basename(page.url()));
  },
);

test('embeds a generated image in a generated document', { tag: '@smoke' }, async ({ page }) => {
  const answer = await generateImageInChat(page);
  const src = await answer.getByRole('img', { name: 'Generiertes Bild' }).getAttribute('src');
  const fileId = /\/api\/files\/([^/]+)\/scaled-image/.exec(src ?? '')?.[1];
  expect(fileId).toBeTruthy();

  const title = 'Bildtest';
  await sendMessage(
    page,
    MOCK_LLM_COMMANDS.CALL_TOOL('generate_document', {
      format: 'docx',
      title,
      content: `# ${title}\n\n![Waldbild](attachment://${encodeURIComponent(fileId ?? '')})`,
    }),
  );

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: `${title}.docx herunterladen` }).click();
  const download = await downloadPromise;

  const bytes = fs.readFileSync(await download.path());
  expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK');
  expect(bytes.includes(Buffer.from('word/media/'))).toBe(true);

  await deleteChat(page, path.basename(page.url()));
});

test(
  'downloads the message as a Word file that embeds the generated image',
  { tag: '@smoke' },
  async ({ page }) => {
    const answer = await generateImageInChat(page);

    const downloadPromise = page.waitForEvent('download');
    await answer
      .getByRole('button', { name: /herunterladen/i })
      .first()
      .click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.docx$/);
    const bytes = fs.readFileSync(await download.path());
    expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK');
    expect(bytes.includes(Buffer.from('word/media/'))).toBe(true);

    await deleteChat(page, path.basename(page.url()));
  },
);
