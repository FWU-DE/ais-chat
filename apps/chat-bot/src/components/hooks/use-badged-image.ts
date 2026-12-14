'use client';

import { logError } from '@shared/logging';
import { useEffect, useState } from 'react';

import { bakeAiBadge } from '@/utils/images/bake-ai-badge';

/** Returns a marked image URL, null on failure, or undefined while loading. */
export function useBadgedImage(source: string | undefined) {
  const [image, setImage] = useState<{ source: string; url: string | null }>();
  useEffect(() => {
    if (!source) return;
    let active = true;
    bakeAiBadge(source)
      .then((blob) => {
        if (active) {
          setImage({ source, url: URL.createObjectURL(blob) });
        }
      })
      .catch((error) => {
        if (active) {
          logError('Failed to bake AI badge into image', error);
          setImage({ source, url: null });
        }
      });
    return () => {
      active = false;
    };
  }, [source]);

  // Keep the previous URL valid until the replacement commits (including badge toggle off/on).
  useEffect(() => {
    const url = image?.url;
    if (url) return () => URL.revokeObjectURL(url);
  }, [image]);

  return image?.source === source ? image?.url : undefined;
}
