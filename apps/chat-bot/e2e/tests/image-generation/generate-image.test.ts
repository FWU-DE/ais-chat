import { expect, test } from '../../fixtures/test';
import { selectDifferentImageModel } from '../../utils/chat';
import { displayedImage } from '../../utils/chat-images';
import { AUTH_FILES } from '../../utils/const';
import { LLM_MODELS } from '../../utils/llm-models';
import { waitForToast } from '../../utils/utils';

test.use({ storageState: AUTH_FILES.teacher });

test('can generate an image and use image actions', { tag: '@smoke' }, async ({ page }) => {
  // navigate to image generation
  await page.goto('/image-generation');
  await page.waitForURL('/image-generation**');

  await selectDifferentImageModel(page, LLM_MODELS.IMAGE_MODEL);

  // send message
  const prompt = 'A duck with a hat';
  await page.getByTestId('image-prompt-input').fill(prompt);
  await page.getByTestId('image-generate-button').click();

  const generatedImage = page.getByTestId('generated-image');
  await expect(generatedImage).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('image-copy-button')).toBeEnabled();

  const trigger = page.getByRole('button', { name: 'Bild im Vollbild öffnen' });
  const dialog = page.getByRole('dialog', { name: 'Bild im Vollbild' });
  const inlineSwitch = page.getByRole('switch', { name: 'KI-Kennzeichnung' });
  const fullscreenSwitch = dialog.getByRole('switch', { name: 'KI-Kennzeichnung' });

  await trigger.press('Enter');
  await expect(fullscreenSwitch).toBeChecked();
  await expect(fullscreenSwitch).toBeEnabled();
  await page.keyboard.press('Shift+Tab');
  await expect(fullscreenSwitch).toBeFocused();
  await page.keyboard.press('Space');
  await expect(fullscreenSwitch).not.toBeChecked();
  await dialog.getByRole('img', { name: prompt }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(inlineSwitch).not.toBeChecked();
  const original = await displayedImage(generatedImage);

  await inlineSwitch.click();
  await generatedImage.click();
  await expect(fullscreenSwitch).toBeChecked();
  await dialog.getByRole('button', { name: 'Bild kopieren' }).click();
  await waitForToast(page, 'Bild in die Zwischenablage kopiert');
  await dialog.click({ position: { x: 2, y: 2 } });
  await expect(dialog).toBeHidden();

  // click on download and verify a file download is triggered
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('image-download-button').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^AIS\.chat-Bild-.+\.png$/);

  // click on copy prompt and check the success toast
  await page.getByTestId('image-copy-prompt-button').click();
  await waitForToast(page, 'Prompt in die Zwischenablage kopiert');

  await page.reload();
  await generatedImage.click();
  await expect(fullscreenSwitch).toBeChecked();
  await expect(dialog.getByRole('button', { name: 'Bild herunterladen' })).toBeEnabled();
  await page.keyboard.press('Escape');

  await test.step('keeps the original usable when the AI badge cannot load', async () => {
    await page.route('**/ai-badge*.svg*', (route) => route.abort());
    await page.reload();
    await expect(page.getByTestId('image-copy-button')).toBeEnabled();
    await expect(inlineSwitch).not.toBeChecked();
    await expect(inlineSwitch).toBeDisabled();
    expect(await displayedImage(generatedImage)).toEqual(original);

    await generatedImage.click();
    await expect(fullscreenSwitch).not.toBeChecked();
    await expect(fullscreenSwitch).toBeDisabled();
    await expect(dialog.getByTestId('image-copy-button')).toBeEnabled();
    await expect(dialog.getByTestId('image-download-button')).toBeEnabled();
    expect(await displayedImage(dialog.getByRole('img', { name: prompt }))).toEqual(original);
  });
});
