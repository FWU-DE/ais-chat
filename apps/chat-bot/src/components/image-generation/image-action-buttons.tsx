'use client';

import { CopyIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import { fetchImageBlob } from '@shared/document-generation/document-images';
import { logError } from '@shared/logging';
import { canvasToBlob, drawImageToCanvas } from '@shared/utils/canvas';
import { Button } from '@ui/components/button';
import { Switch } from '@ui/components/switch';
import { useTranslations } from 'next-intl';
import React from 'react';

import { downloadFileFromBlob } from '@/utils/files/blob-download';

import { useToast } from '../common/toast';

export type AiBadgeSwitchProps = {
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
};

interface ImageActionButtonsProps {
  imageRef: React.RefObject<HTMLImageElement | null>;
  fileId: string;
  isImageReady: boolean;
  badgeSwitch?: AiBadgeSwitchProps;
}

export function ImageActionButtons({
  imageRef,
  fileId,
  isImageReady,
  badgeSwitch,
}: ImageActionButtonsProps) {
  const toast = useToast();
  const t = useTranslations('image-generation');

  async function handleCopyImage() {
    try {
      const img = imageRef.current;
      if (!img?.complete || !img.naturalWidth) {
        throw new Error('Image not loaded');
      }

      // Start the write within the click for Safari, while the canvas encodes the PNG.
      const png = canvasToBlob(drawImageToCanvas(img).canvas);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      toast.success(t('copy-image-success'));
    } catch (error) {
      logError('Failed to copy image to clipboard', error);
      toast.error(t('copy-image-error'));
    }
  }

  async function handleDownloadImage() {
    try {
      const img = imageRef.current;
      if (!img?.complete || !img.naturalWidth || !img.currentSrc) {
        throw new Error('Image not loaded');
      }

      const blob = await fetchImageBlob(img.currentSrc);
      // Keep raster originals. Render local SVG previews to PNG just like stored uploads.
      const format = ['png', 'jpeg', 'webp'].find((type) => blob.type === `image/${type}`);
      const file = format ? blob : await canvasToBlob(drawImageToCanvas(img).canvas);
      downloadFileFromBlob(file, `AIS.chat-Bild-${fileId}.${format ?? 'png'}`);
    } catch (error) {
      logError('Failed to download image', error);
      toast.error(t('download-image-error'));
    }
  }

  return (
    <div className="flex mt-1.5 items-center justify-between">
      <div className="flex">
        <Button
          onClick={handleCopyImage}
          variant="ghost"
          size="icon-sm"
          title={t('copy-image-tooltip')}
          aria-label={t('copy-image-tooltip')}
          data-testid="image-copy-button"
          disabled={!isImageReady}
        >
          <CopyIcon />
        </Button>
        <Button
          onClick={handleDownloadImage}
          variant="ghost"
          size="icon-sm"
          title={t('download-image-tooltip')}
          aria-label={t('download-image-tooltip')}
          data-testid="image-download-button"
          disabled={!isImageReady}
        >
          <DownloadSimpleIcon />
        </Button>
      </div>
      {badgeSwitch && (
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          {/* Switching to an unavailable marked image would unmount the fullscreen dialog. */}
          <Switch {...badgeSwitch} disabled={!isImageReady || badgeSwitch.disabled} />
          <span>{t('ai-badge-toggle-label')}</span>
        </label>
      )}
    </div>
  );
}
