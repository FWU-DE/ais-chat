import Image from 'next/image';
import { useTranslations } from 'next-intl';

import aiBadge from '@/assets/ai-badge.png';
import { isImageFile } from '@/utils/files/generic';

const ATTACHMENT_PREFIX = 'attachment://';
const IMAGE_WIDTH = 200;
const IMAGE_HEIGHT = 200;
const AI_BADGE_SIZE = 56;
const AI_BADGE_OFFSET = 28;
const MAX_ALT_LENGTH = 200;

function getFileIdFromAttachmentSrc(src: string): string | undefined {
  if (!src.startsWith(ATTACHMENT_PREFIX)) {
    return undefined;
  }
  try {
    const fileId = decodeURIComponent(src.slice(ATTACHMENT_PREFIX.length));
    return fileId.length > 0 ? fileId : undefined;
  } catch {
    return undefined;
  }
}

/** Maps `attachment://<fileId>` to the authenticated scaled-image route. Other targets are not rendered. */
export function getGeneratedImageSrc(src: string | undefined): string | undefined {
  const fileId = src === undefined ? undefined : getFileIdFromAttachmentSrc(src);
  if (fileId === undefined) {
    return undefined;
  }
  return `/api/files/${encodeURIComponent(fileId)}/scaled-image?width=${IMAGE_WIDTH}&height=${IMAGE_HEIGHT}`;
}

/** Images of an answer are already shown inside its text, so they are not listed as attachments again. */
export function withoutAnswerImages<T extends { name: string }>(
  role: string,
  files: T[] | undefined,
): T[] | undefined {
  if (role !== 'assistant' || files === undefined) {
    return files;
  }
  return files.filter((file) => !isImageFile(file.name));
}

/** Uses the model's alt text when it is non-empty, capped in length; otherwise the fallback label. */
export function getGeneratedImageAlt(alt: string | undefined, fallback: string): string {
  const trimmed = alt?.trim() ?? '';
  return trimmed.length > 0 ? trimmed.slice(0, MAX_ALT_LENGTH) : fallback;
}

export function GeneratedImage({ src, alt }: { src: string | undefined; alt?: string }) {
  const t = useTranslations('common');
  const imageSrc = getGeneratedImageSrc(src);

  if (imageSrc === undefined) {
    return null;
  }

  return (
    <span className="relative my-4 block w-fit max-w-full">
      <Image
        src={imageSrc}
        alt={getGeneratedImageAlt(alt, t('generated-image-alt'))}
        width={IMAGE_WIDTH}
        height={IMAGE_HEIGHT}
        loading="eager"
        className="h-auto w-auto max-w-full rounded-enterprise-md object-contain"
        unoptimized
      />
      <Image
        src={aiBadge}
        alt=""
        aria-hidden="true"
        width={AI_BADGE_SIZE}
        height={AI_BADGE_SIZE}
        className="pointer-events-none absolute"
        style={{ right: AI_BADGE_OFFSET, bottom: AI_BADGE_OFFSET }}
        unoptimized
      />
    </span>
  );
}
