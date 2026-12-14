'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { createContext, useContext } from 'react';
import type { Components } from 'react-markdown';

import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';
import { getScaledImageUrl } from '@/utils/files/scaled-image';
import { type ConversationImages, getChatImageAlt } from '@/utils/images/conversation-images';

import { useBadgedImage } from '../hooks/use-badged-image';

export const ConversationImagesContext = createContext<ConversationImages>(new Map());

export const ChatImage: Components['img'] = ({ src, alt, title }) => {
  if (typeof src !== 'string' || !src) return null;
  if (src.startsWith('attachment://')) return <AttachmentImage reference={src} alt={alt} />;

  // eslint-disable-next-line @next/next/no-img-element -- Preserve react-markdown's native rendering for sanitized URLs.
  return <img src={src} alt={alt ?? ''} title={title} />;
};

function AttachmentImage({ reference, alt }: { reference: string; alt?: string }) {
  const t = useTranslations('common');
  const images = useContext(ConversationImagesContext);
  const image = images.get(reference);
  const source = image && (image.localUrl ?? getScaledImageUrl(image.id));
  const markedUrl = useBadgedImage(image?.generated ? source : undefined);
  if (!image) return null;

  const url = image.generated ? markedUrl : source;
  const description = getChatImageAlt(alt, image, t('generated-image-alt'));
  return (
    <span data-chat-image-source={source} data-chat-image-alt={description}>
      {url === null && description}
      {url && (
        <Image
          src={url}
          alt={description}
          data-chat-image=""
          width={MAX_SCALED_IMAGE_DIMENSION}
          height={MAX_SCALED_IMAGE_DIMENSION}
          className="my-4 block h-auto w-[270px] max-w-full rounded-enterprise-md"
          unoptimized
        />
      )}
    </span>
  );
}
