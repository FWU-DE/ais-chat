import Image from 'next/image';
import React from 'react';

import aiBadge from '@/assets/ai-badge.png';

type GeneratedChatImageProps = Omit<React.ComponentProps<'img'>, 'src'> & {
  src: string;
};

export function GeneratedChatImage({ src, ...props }: GeneratedChatImageProps) {
  return (
    <span className="relative my-3 inline-block max-w-[min(100%,400px)] align-top">
      {/* The route verifies ownership; only a per-message file mapping authorizes this ID. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...props}
        src={src}
        className="block h-auto max-h-[70vh] max-w-full rounded-lg object-contain"
        data-chat-generated-image=""
        data-chat-generated-image-source={src}
        data-chat-generated-image-badge="true"
        alt={props.alt ?? ''}
      />
      <Image
        src={aiBadge}
        alt=""
        aria-hidden="true"
        width={56}
        height={56}
        loading="eager"
        unoptimized
        className="pointer-events-none absolute right-[3.65%] bottom-[3.65%] h-auto w-[7.3%]"
      />
    </span>
  );
}
