import { expect, test } from '../../fixtures/test';
import { selectDifferentImageModel } from '../../utils/chat';
import { AUTH_FILES } from '../../utils/const';
import { LLM_MODELS } from '../../utils/llm-models';

test.use({ storageState: AUTH_FILES.teacher });

test(
  'can edit an image by uploading a reference image and providing a prompt',
  { tag: '@smoke' },
  async ({ page }) => {
    // Navigate to image generation
    await page.goto('/image-generation');
    await page.waitForURL('/image-generation**');

    // The mock image model supports image inputs, so edits can run without real credentials
    await selectDifferentImageModel(page, LLM_MODELS.IMAGE_MODEL);

    // Upload the reference image via the image-generation-specific upload button
    const uploadButton = page.getByTestId('image-generation-upload-button');
    await expect(uploadButton).toBeVisible();

    const fileInput = page.locator('input[type="file"]');
    const uploadPromise = page.waitForResponse('/api/v1/files');
    await fileInput.setInputFiles('./e2e/fixtures/file-upload/sample.jpg');
    const uploadResult = await uploadPromise;
    expect(uploadResult.status(), 'File upload failed for sample.jpg').toBe(200);

    // Attachment preview should now be visible above the submit button
    await expect(page.getByAltText('sample.jpg')).toBeVisible();

    // Send the edit prompt
    const prompt = 'Make this image cyberpunk';
    await page.getByTestId('image-prompt-input').fill(prompt);
    await page.getByTestId('image-generate-button').click();

    await expect(page.getByText('Verwendete Anhänge')).toBeVisible();

    const generatedImage = page.getByTestId('generated-image');
    await expect(generatedImage).toBeVisible({ timeout: 30_000 });
    await page.getByAltText('sample.jpg').click();
    const dialog = page.getByRole('dialog', { name: 'Bild im Vollbild' });
    await expect(dialog.getByRole('button', { name: 'Bild kopieren' })).toBeEnabled();
    await expect(dialog.getByRole('switch')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Schließen' }).click();

    await page.getByTestId('image-prompt-input').fill('Make the generated image brighter');
    await page.getByTestId('image-generate-button').click();

    await expect(page.getByTestId('image-version-select')).toBeVisible({ timeout: 30_000 });
    // A previous result used as input has the same actions as an upload.
    await page.getByAltText('Generiertes Bild', { exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Bild herunterladen' })).toBeEnabled();
    await expect(dialog.getByRole('switch')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByTestId('image-version-select').click();
    await expect(page.getByTestId('image-version-option-0')).toBeVisible();
    await expect(page.getByTestId('image-version-option-1')).toBeVisible();
    await page.getByTestId('image-version-option-0').click();
    await expect(generatedImage).toBeVisible();
  },
);
