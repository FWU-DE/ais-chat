'use client';

import { ImageSquareIcon } from '@phosphor-icons/react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { AiBadge } from './ai-label/ai-badge';

export function CustomChatAvatarImage({
  pictureUrl,
  isAiSimulated,
}: {
  pictureUrl: string | undefined;
  isAiSimulated: boolean;
}) {
  const t = useTranslations('custom-chat.image');

  return (
    <AiBadge isAiSimulated={isAiSimulated && Boolean(pictureUrl)} size="lg">
      <div className="relative w-35 h-35 justify-center items-center flex">
        {pictureUrl ? (
          <Image
            src={pictureUrl}
            fill
            unoptimized
            alt={t('profile-picture')}
            className="rounded-full"
            priority
          />
        ) : (
          <div className="rounded-full bg-primary/7 flex items-center justify-center w-full h-full">
            <ImageSquareIcon className="text-primary/30 rounded-full size-18" weight="thin" />
          </div>
        )}
      </div>
    </AiBadge>
  );
}
