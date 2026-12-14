'use client';

import { CopyIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import { logError } from '@shared/logging';
import { canvasToBlob, drawImageToCanvas } from '@shared/utils/canvas';
import { Button } from '@ui/components/button';
import { Switch } from '@ui/components/switch';
import { useTranslations } from 'next-intl';
import React from 'react';

import { downloadFileFromBlob } from '@/utils/files/blob-download';

import { useToast } from '../common/toast';

interface ImageActionButtonsProps {
  imageRef: React.RefObject<HTMLImageElement | null>;
  fileId: string;
  isImageReady: boolean;
  showAiBadge: boolean;
  onShowAiBadgeChange: (checked: boolean) => void;
}

export function ImageActionButtons({
  imageRef,
  fileId,
  isImageReady,
  showAiBadge,
  onShowAiBadgeChange,
}: ImageActionButtonsProps) {
  const toast = useToast();
  const t = useTranslations('image-generation');

  async function handleCopyImage() {
    try {
      const img = imageRef.current;
      if (!img || !img.complete) {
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
      if (!img || !img.complete || !img.currentSrc) {
        throw new Error('Image not loaded');
      }

      const response = await fetch(img.currentSrc);
      if (!response.ok) {
        throw new Error('Failed to fetch image for download');
      }
      const blob = await response.blob();
      // The marked copy is PNG. With the badge off, the provider may return JPEG or WebP.
      const extension = ['jpeg', 'webp'].find((format) => blob.type === `image/${format}`) ?? 'png';
      downloadFileFromBlob(blob, `AIS.chat-Bild-${fileId}.${extension}`);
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
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <Switch
          checked={showAiBadge}
          onCheckedChange={onShowAiBadgeChange}
          disabled={!isImageReady}
        />
        <span>{t('ai-badge-toggle-label')}</span>
      </label>
    </div>
  );
}
