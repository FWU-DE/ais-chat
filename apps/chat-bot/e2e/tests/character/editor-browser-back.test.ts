import { nanoid } from 'nanoid';

import { expect, test } from '../../fixtures/test';
import { createCharacter, deleteCharacter } from '../../utils/character';
import { AUTH_FILES } from '../../utils/const';

test.use({ storageState: AUTH_FILES.teacher });

test(
  'browser back from the character editor saves pending changes and returns to the overview',
  { tag: '@smoke' },
  async ({ page }) => {
    const characterName = 'Back Button ' + nanoid(8);

    await createCharacter(page);
    const editorUrl = page.url();

    let saveRequested: () => void = () => {};
    const saveRequestedPromise = new Promise<void>((resolve) => (saveRequested = resolve));
    let releaseSave: () => void = () => {};
    const releaseSavePromise = new Promise<void>((resolve) => (releaseSave = resolve));

    await page.route('**/characters/editor/**', async (route) => {
      const request = route.request();
      if (request.method() !== 'POST' || request.headers()['next-action'] === undefined) {
        await route.continue();
        return;
      }
      saveRequested();
      await releaseSavePromise;
      await route.continue();
    });

    await page.getByTestId('character-name-input').fill(characterName);
    // page.goBack() would wait for the navigation, which only happens after the save is released
    await page.evaluate(() => window.history.back());

    await saveRequestedPromise;
    await expect(page).toHaveURL(editorUrl);

    releaseSave();
    await expect(page).toHaveURL(/\/characters$/);

    await expect(page.getByText(characterName).first()).toBeVisible({ timeout: 15000 });

    await deleteCharacter(page, characterName);
  },
);
