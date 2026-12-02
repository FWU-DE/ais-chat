import sharp from 'sharp';

const MAX_BADGE_SIZE = 56;
const MAX_PADDING = 28;

export async function addGeneratedImageBadge(imageBuffer: Buffer): Promise<{
  buffer: Buffer;
  contentType: 'image/png';
}> {
  const image = sharp(imageBuffer);
  const { width, height } = await image.metadata();

  if (!width || !height) {
    throw new Error('Generated image has invalid dimensions');
  }

  const shorterDimension = Math.min(width, height);
  const badgeSize = Math.max(1, Math.min(MAX_BADGE_SIZE, Math.round(shorterDimension * 0.16)));
  const padding = Math.min(MAX_PADDING, Math.round(shorterDimension * 0.08));
  const badge = Buffer.from(createBadgeSvg(badgeSize));
  const buffer = await image
    .composite([
      {
        input: badge,
        left: Math.max(0, width - badgeSize - padding),
        top: Math.max(0, height - badgeSize - padding),
      },
    ])
    .png()
    .toBuffer();

  return { buffer, contentType: 'image/png' };
}

function createBadgeSvg(size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 150 150"><circle cx="75" cy="75" r="74" fill="#000" stroke="#426b49" stroke-width="2"/><text x="75" y="101" fill="#fff" font-family="Arial,sans-serif" font-size="72" font-weight="700" text-anchor="middle">AI</text></svg>`;
}
