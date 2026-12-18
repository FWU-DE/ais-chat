'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { createContext, useContext } from 'react';
import type { Components } from 'react-markdown';

import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';
import { getImageUrlAtSize } from '@/utils/files/scaled-image';
import { type ConversationImages, getChatImageAlt } from '@/utils/images/conversation-images';

import { ImageFullscreen } from '../common/image-fullscreen';
import { useBadgedImage } from '../hooks/use-badged-image';
import { useChatImageLabels } from './chat-image-labels';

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
  const { hiddenBadgeFileIds, setBadgeVisible } = useChatImageLabels();
  const source = image && getImageUrlAtSize(image.id, image.localUrl);
  const markedUrl = useBadgedImage(image?.generated ? source : undefined);
  if (!image) return null;

  const badgeSwitch = image.generated
    ? {
        checked: !hiddenBadgeFileIds.has(image.id),
        disabled: !markedUrl,
        onCheckedChange: (checked: boolean) => setBadgeVisible(image.id, checked),
      }
    : undefined;
  const url = badgeSwitch?.checked ? markedUrl : source;
  const description = getChatImageAlt(alt, image, t('generated-image-alt'));
  return (
    <span data-chat-image-source={source} data-chat-image-alt={description}>
      {url === null && description}
      {url && (
        <ImageFullscreen
          fileId={image.id}
          src={url}
          alt={description}
          badgeSwitch={badgeSwitch}
          className="my-4 w-[270px]"
        >
          <Image
            src={url}
            alt={description}
            data-chat-image=""
            width={MAX_SCALED_IMAGE_DIMENSION}
            height={MAX_SCALED_IMAGE_DIMENSION}
            className="h-auto w-full rounded-enterprise-md"
            // Reuse the badge source and update offscreen copies that Firefox would leave stale.
            crossOrigin={image.generated ? 'anonymous' : undefined}
            loading={image.generated ? 'eager' : undefined}
            unoptimized
          />
        </ImageFullscreen>
      )}
    </span>
  );
}
