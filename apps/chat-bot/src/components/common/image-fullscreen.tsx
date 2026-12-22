'use client';

import { CornersOutIcon, XIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@ui/components/dialog';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type ReactNode, useRef, useState } from 'react';

import { MAX_SCALED_IMAGE_DIMENSION } from '@/const';
import { cn } from '@/utils/tailwind';

import {
  type AiBadgeSwitchProps,
  ImageActionButtons,
} from '../image-generation/image-action-buttons';

type FullscreenImageProps = {
  src: string;
  alt: string;
  fileId: string;
  badgeSwitch?: AiBadgeSwitchProps;
};

export function ImageFullscreen({
  children,
  className,
  ...image
}: FullscreenImageProps & { children: ReactNode; className?: string }) {
  const t = useTranslations('common');
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={cn(
          'relative block max-w-full cursor-pointer rounded-enterprise-md focus-visible:ring-3 focus-visible:ring-ring',
          className,
        )}
        aria-label={`${t('open-image-fullscreen')} (${image.alt})`}
      >
        {children}
        {image.badgeSwitch && (
          <Button
            asChild
            variant="secondary"
            size="icon"
            className="absolute top-2 right-2 rounded-full bg-background text-primary shadow-md hover:bg-muted"
          >
            <span aria-hidden="true">
              <CornersOutIcon />
            </span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        variant="lg"
        className="inset-0 sm:inset-0 items-center justify-center gap-0 overflow-hidden rounded-none bg-background/90 shadow-none backdrop-blur-md"
        aria-describedby={undefined}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
        onKeyDown={(event) => {
          // Radix otherwise dismisses only the copy/download toast on the first Escape.
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) setOpen(false);
        }}
      >
        <DialogTitle className="sr-only">{t('image-fullscreen')}</DialogTitle>
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon-round"
            className="absolute top-1 right-1"
            aria-label={t('close')}
          >
            <XIcon className="size-6" />
          </Button>
        </DialogClose>
        <FullscreenImageContent {...image} />
      </DialogContent>
    </Dialog>
  );
}

function FullscreenImageContent({ src, alt, fileId, badgeSwitch }: FullscreenImageProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState<{ src: string; ratio: number | null }>();
  const t = useTranslations('common');
  const isCurrentSource = loaded?.src === src;
  // Toggling the AI label changes the URL but keeps the dimensions. Hold the layout while it loads.
  const ratio = loaded?.ratio;
  // Fit the actual image bounds so the bar aligns with its edges and empty space remains clickable.
  const maxHeight = 'calc(100dvh - 9rem)';
  const width = ratio ? `min(100%, ${maxHeight} * ${ratio})` : undefined;

  return (
    <>
      {isCurrentSource && ratio === null ? (
        <p role="alert">{t('image-load-error')}</p>
      ) : (
        <Image
          ref={imageRef}
          src={src}
          alt={alt}
          width={MAX_SCALED_IMAGE_DIMENSION}
          height={MAX_SCALED_IMAGE_DIMENSION}
          unoptimized
          loading="eager"
          // Avoid a blank frame while switching between the original and the marked image.
          decoding={badgeSwitch ? 'sync' : undefined}
          crossOrigin="anonymous"
          className="h-auto object-contain"
          style={{ width, maxHeight }}
          onLoad={({ currentTarget: img }) =>
            setLoaded({ src, ratio: img.naturalWidth / img.naturalHeight })
          }
          onError={() => setLoaded({ src, ratio: null })}
        />
      )}
      <div className="min-w-[min(100%,15rem)]" style={{ width }}>
        <ImageActionButtons
          imageRef={imageRef}
          fileId={fileId}
          badgeSwitch={badgeSwitch}
          isImageReady={isCurrentSource && Boolean(ratio)}
        />
      </div>
    </>
  );
}
