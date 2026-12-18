'use client';

import { type RefObject, useEffect, useRef } from 'react';

import { isSidebarFocusLost } from '@/components/navigation/sidebar/sidebar-focus';

/**
 * Focuses `ref` once the sidebar switches to the state `focusWhenOpen`, but only if the focus
 * got lost on the way. Otherwise keyboard users would continue at the start of the page.
 */
export function useRestoreFocusOnToggle({
  ref,
  isOpen,
  focusWhenOpen,
  enabled = true,
}: {
  ref: RefObject<HTMLElement | null>;
  isOpen: boolean;
  focusWhenOpen: boolean;
  enabled?: boolean;
}) {
  const wasOpenRef = useRef(isOpen);

  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (enabled && wasOpen !== isOpen && isOpen === focusWhenOpen && isSidebarFocusLost()) {
      ref.current?.focus();
    }
  }, [ref, isOpen, focusWhenOpen, enabled]);
}
