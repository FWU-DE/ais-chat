import path from 'node:path';

import type { Page } from '@playwright/test';
import { dbGetAllFileIdByConversationId } from '@shared/db/functions/files';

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
