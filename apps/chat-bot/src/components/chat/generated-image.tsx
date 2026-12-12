'use client';

import { logError } from '@shared/logging';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import aiBadge from '@/assets/ai-badge.png';
import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';
import { isImageFile } from '@/utils/files/generic';
import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

const ATTACHMENT_PREFIX = 'attachment://';
const IMAGE_WIDTH = 270;
const IMAGE_HEIGHT = 270;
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

function getScaledImageUrl(src: string | undefined, dimension: number): string | undefined {
  const fileId = src === undefined ? undefined : getFileIdFromAttachmentSrc(src);
  if (fileId === undefined) {
    return undefined;
  }
  return `/api/files/${encodeURIComponent(fileId)}/scaled-image?width=${dimension}&height=${dimension}`;
}

/** Maps `attachment://<fileId>` to the authenticated scaled-image route. Other targets are not rendered. */
export function getGeneratedImageSrc(src: string | undefined): string | undefined {
  return getScaledImageUrl(src, IMAGE_WIDTH);
}

/** The largest scaled image of a generated image; the AI badge is baked into it, as on the image page. */
export function getGeneratedImageSourceSrc(src: string | undefined): string | undefined {
  return getScaledImageUrl(src, MAX_SCALED_IMAGE_DIMENSION);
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
  const sourceSrc = getGeneratedImageSourceSrc(src);
  const [baked, setBaked] = useState<{ sourceSrc: string; objectUrl: string } | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (sourceSrc === undefined) return;
    let cancelled = false;
    let objectUrl: string | undefined;
    bakeAiBadge(sourceSrc, aiBadge.src)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBaked({ sourceSrc, objectUrl });
      })
      .catch((error) => {
        if (cancelled) return;
        logError('Failed to bake AI badge into generated image', error);
        setFailedSrc(sourceSrc);
      });
    return () => {
      cancelled = true;
      if (objectUrl !== undefined) URL.revokeObjectURL(objectUrl);
    };
  }, [sourceSrc]);

  if (imageSrc === undefined) {
    return null;
  }

  let displaySrc: string | undefined;
  if (failedSrc === sourceSrc) {
    displaySrc = imageSrc;
  } else if (baked !== null && baked.sourceSrc === sourceSrc) {
    displaySrc = baked.objectUrl;
  }

  if (displaySrc === undefined) {
    return null;
  }

  return (
    <span className="relative my-4 block w-fit max-w-full">
      <Image
        src={displaySrc}
        alt={getGeneratedImageAlt(alt, t('generated-image-alt'))}
        data-generated-image=""
        data-generated-image-source={sourceSrc}
        width={IMAGE_WIDTH}
        height={IMAGE_HEIGHT}
        loading="eager"
        className="h-auto w-[270px] max-w-full rounded-enterprise-md object-contain"
        unoptimized
      />
    </span>
  );
}
