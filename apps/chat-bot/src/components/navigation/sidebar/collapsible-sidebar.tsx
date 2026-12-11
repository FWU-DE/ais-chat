'use client';

import { useSidebar } from '@ais-chat/ui/components/sidebar';
import { PlusSquareIcon, SidebarSimpleIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { LabelTooltip } from '@ui/components/tooltip';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';

/**
 * Returns true when the keyboard focus got lost, e.g. because the focused toggle button was
 * removed from the DOM or the sidebar it was in became inert.
 */
export function isSidebarFocusLost() {
  const activeElement = document.activeElement;
  return (
    activeElement === null ||
    activeElement === document.body ||
    activeElement.closest('[data-slot="sidebar-container"][inert]') !== null
  );
}

export function ToggleSidebarButton({ forceVisibility = false }: { forceVisibility?: boolean }) {
  const { toggleSidebar, open, isMobile, openMobile } = useSidebar();
  const isOpen = isMobile ? openMobile : open;
  const t = useTranslations('common');
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(isOpen);

  // Move the focus back to this button after the sidebar was closed,
  // otherwise keyboard users would continue at the start of the page.
  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (wasOpen && !isOpen && isSidebarFocusLost()) {
      buttonRef.current?.focus();
    }
  }, [isOpen]);

  if (isOpen && !forceVisibility) return null;

  const label = t(isOpen ? 'sidebar-toggle-close' : 'sidebar-toggle-open');

  return (
    <LabelTooltip label={label}>
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon-round"
        onClick={toggleSidebar}
        aria-label={label}
        aria-expanded={isOpen}
      >
        <SidebarSimpleIcon className="size-6 text-primary" aria-hidden="true" />
      </Button>
    </LabelTooltip>
  );
}

export function NewChatButton({ forceVisibility = false }: { forceVisibility?: boolean }) {
  const { open, toggleSidebar, isMobile, openMobile } = useSidebar();
  const router = useRouter();
  const isOpen = isMobile ? openMobile : open;
  const t = useTranslations('sidebar');

  function handleOpenNewChat() {
    if (isMobile && openMobile) {
      toggleSidebar();
    }
    router.push('/');
  }

  if (isOpen && !forceVisibility) return null;

  return (
    <LabelTooltip label={t('new-chat')}>
      <Button
        variant="ghost"
        size="icon-round"
        onClick={handleOpenNewChat}
        className="text-primary"
        aria-label={t('new-chat')}
      >
        <PlusSquareIcon className="size-6 text-primary" aria-hidden="true" />
      </Button>
    </LabelTooltip>
  );
}
