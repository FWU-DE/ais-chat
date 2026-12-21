import { readFile } from 'node:fs/promises';

import { expect, type Locator, type Page } from '@playwright/test';
import JSZip from 'jszip';
import sharp from 'sharp';

// The mock provider returns a solid color per file. Only the AI badge adds other colors.
async function inspectImage(bytes: Buffer) {
  const pixels = await sharp(bytes).removeAlpha().raw().toBuffer();
  const color = pixels.subarray(0, 3);
  const solid = Buffer.alloc(pixels.length, color);
  return { color: color.toString('hex'), labeled: !pixels.equals(solid) };
}

export async function displayedImage(image: Locator) {
  await expect(image).toBeVisible();
  // Off-screen images are lazy-loaded, and Firefox keeps painting the old bitmap until the new src loads.
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.currentSrc === img.src))
    .toBe(true);
  const png = await image.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
    return canvas.toDataURL().split(',')[1]!;
  });
  return inspectImage(Buffer.from(png, 'base64'));
}

export async function readDownload(button: Locator) {
  const downloading = button.page().waitForEvent('download');
  await button.click();
  const download = await downloading;
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

export async function readWordImages(button: Locator) {
  const { name, bytes } = await readDownload(button);
  expect(name).toMatch(/\.docx$/);

  const zip = await JSZip.loadAsync(bytes);
  // Word reuses a single media file for repeated images. Follow references in reading order.
  const paths = await button.page().evaluate(
    ({ documentXml, relationshipsXml }) => {
      const parser = new DOMParser();
      const document = parser.parseFromString(documentXml, 'application/xml');
      const relationships = parser.parseFromString(relationshipsXml, 'application/xml');
      return Array.from(document.getElementsByTagNameNS('*', 'blip'), (image) => {
        const id = image.getAttribute('r:embed');
        return relationships.querySelector(`[Id="${id}"]`)!.getAttribute('Target')!;
      });
    },
    {
      documentXml: await zip.file('word/document.xml')!.async('text'),
      relationshipsXml: await zip.file('word/_rels/document.xml.rels')!.async('text'),
    },
  );
  return Promise.all(
    paths.map(async (target) =>
      inspectImage(await zip.file(`word/${target}`)!.async('nodebuffer')),
    ),
  );
}

export async function readCopiedReply(page: Page) {
  const reply = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    if (!item?.types.includes('text/html')) return null;
    const html = await (await item.getType('text/html')).text();
    const plain = await (await item.getType('text/plain')).text();
    const document = new DOMParser().parseFromString(html, 'text/html');
    return {
      images: Array.from(document.images, (image) => image.src.split(',')[1]!),
      plain: plain.replace(/\s+/g, ' ').trim(),
    };
  });
  if (!reply) return null;
  const images = await Promise.all(
    reply.images.map((png) => inspectImage(Buffer.from(png, 'base64'))),
  );
  return { images, plain: reply.plain };
}
