import fs from 'node:fs';

import path from 'path';

import type { GeneratedDocumentFormat } from '@/utils/files/generated-document-format';

import { expect, test } from '../../fixtures/test';
import { deleteChat, sendMessage } from '../../utils/chat';
import { AUTH_FILES, MOCK_LLM_COMMANDS } from '../../utils/const';

test.use({ storageState: AUTH_FILES.teacher });

const TITLE = 'Testdokument';
const MARKDOWN = '# Testdokument\n\nInhalt mit **fett** und → Pfeil.';
const HTML =
  '<!doctype html><html><head><title>Testdokument</title></head><body><p>Inhalt</p></body></html>';

const DOCUMENTS: Record<GeneratedDocumentFormat, { content: string; signature: string }> = {
  docx: { content: MARKDOWN, signature: 'PK' },
  pptx: { content: MARKDOWN, signature: 'PK' },
  pdf: { content: MARKDOWN, signature: '%PDF' },
  html: { content: HTML, signature: '<!doctype html>' },
};

for (const [format, { content, signature }] of Object.entries(DOCUMENTS) as [
  GeneratedDocumentFormat,
  (typeof DOCUMENTS)[GeneratedDocumentFormat],
][]) {
  test(`downloads a generated ${format} document`, { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/');
    await sendMessage(
      page,
      MOCK_LLM_COMMANDS.CALL_TOOL('generate_document', { format, title: TITLE, content }),
    );

    const fileName = `${TITLE}.${format}`;
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: `${fileName} herunterladen` }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe(fileName);
    const bytes = fs.readFileSync(await download.path());
    expect(bytes.subarray(0, signature.length).toString('latin1')).toBe(signature);

    await deleteChat(page, path.basename(page.url()));
  });
}
