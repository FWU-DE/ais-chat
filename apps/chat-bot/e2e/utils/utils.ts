import { expect, Locator, Page } from '@playwright/test';

export async function startShare(page: Page, { id }: { id: string }) {
  await page.waitForURL((url) => url.pathname.endsWith(`/editor/${id}`));
  const editorUrl = page.url();

  await page.getByTestId('usage-time-select').click();
  await page.getByTestId('usage-time-option-30').click();
  await page.getByTestId('start-share-button').click();

  await page.waitForURL(`**/editor/${id}/share`);

  // Navigate back to editor so the caller can interact with the active share UI
  await page.goto(editorUrl, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('stop-share-button')).toBeVisible({ timeout: 30_000 });
}

export async function stopShare(page: Page) {
  const stopButton = page.getByTestId('stop-share-button');
  await expect(stopButton).toBeVisible();

  const stopShareDialog = page.getByTestId('stop-share-dialog');
  await expect(async () => {
    if (!(await stopShareDialog.isVisible())) {
      await stopButton.click();
    }
    await expect(stopShareDialog).toBeVisible();
  }).toPass({ timeout: 15_000 });
  await page.getByTestId('stop-share-confirm-button').click();
  await expect(stopShareDialog).not.toBeVisible();
}

// The toast region label is localized, e.g. "Benachrichtigungen (F8)"
function getToastRegion(page: Page) {
  return page.getByRole('region', { name: /\(F8\)$/ });
}

export async function waitForToast(page: Page, msg?: string) {
  await getToastRegion(page).locator('li', { hasText: msg }).waitFor();
}

// Success toasts auto-close after 13 seconds, error toasts must be closed manually
export async function waitForToastDisappear(page: Page) {
  await expect(getToastRegion(page).locator('li')).toBeHidden({ timeout: 15_000 });
}

export async function waitForChatHistory(page: Page) {
  await page.getByTestId('chat-search').waitFor();
  await expect(page.getByTestId('chat-history-loading')).toBeHidden();
}

export async function waitForAutosave(page: Page) {
  await expect(page.getByTestId('autosave-saved').first()).toBeVisible({ timeout: 5000 });
}

export async function openCollapsible(toggle: Locator) {
  if ((await toggle.getAttribute('data-state')) === 'open') {
    return;
  }

  await expect(toggle).toHaveAttribute('data-state', 'closed');
  await expect(async () => {
    if ((await toggle.getAttribute('data-state')) === 'closed') {
      await toggle.click();
    }

    await expect(toggle).toHaveAttribute('data-state', 'open', { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

export async function confirmDuplicate(page: Page) {
  const confirmButton = page.getByTestId('custom-chat-confirm-button').first();
  await expect(confirmButton).toBeVisible();
  await confirmButton.click();
}
