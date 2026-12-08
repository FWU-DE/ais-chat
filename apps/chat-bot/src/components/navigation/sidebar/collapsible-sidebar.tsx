'use client';

import { useSidebar } from '@ais-chat/ui/components/sidebar';
import { PlusSquareIcon, SidebarSimpleIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { ActionTooltip } from '@ui/components/tooltip';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

export const SIDEBAR_OPEN_BUTTON_ID = 'sidebar-open-button';
export const SIDEBAR_CLOSE_BUTTON_ID = 'sidebar-close-button';

/**
 * Moves focus to the element with the given id after the next render,
 * e.g. to the counterpart toggle button once the sidebar has been opened or closed.
 */
export function focusElementAfterRender(id: string) {
  requestAnimationFrame(() => {
    document.getElementById(id)?.focus();
  });
}

export function ToggleSidebarButton({ forceVisibility = false }: { forceVisibility?: boolean }) {
  const { toggleSidebar, open, isMobile, openMobile } = useSidebar();
  const isOpen = isMobile ? openMobile : open;
  const t = useTranslations('common');

  if (isOpen && !forceVisibility) return null;

  const label = t(isOpen ? 'sidebar-toggle-close' : 'sidebar-toggle-open');

  function handleToggle() {
    toggleSidebar();
    if (!isOpen && !isMobile) {
      focusElementAfterRender(SIDEBAR_CLOSE_BUTTON_ID);
    }
  }

  return (
    <ActionTooltip label={label}>
      <Button
        id={SIDEBAR_OPEN_BUTTON_ID}
        variant="ghost"
        size="icon-round"
        onClick={handleToggle}
        aria-label={label}
        aria-expanded={isOpen}
      >
        <SidebarSimpleIcon className="size-6 text-primary" aria-hidden="true" />
      </Button>
    </ActionTooltip>
  );
}

export function NewChatButton({ forceVisibility = false }: { forceVisibility?: boolean }) {
  const { open, toggleSidebar, isMobile, openMobile } = useSidebar();
  const router = useRouter();
  const t = useTranslations('sidebar');
  const isOpen = isMobile ? openMobile : open;

  function handleOpenNewChat() {
    if (isMobile && openMobile) {
      toggleSidebar();
    }
    router.push('/');
  }

  if (isOpen && !forceVisibility) return null;

  return (
    <ActionTooltip label={t('new-chat')}>
      <Button
        variant="ghost"
        size="icon-round"
        onClick={handleOpenNewChat}
        className="text-primary"
        aria-label={t('new-chat')}
      >
        <PlusSquareIcon className="size-6 text-primary" aria-hidden="true" />
      </Button>
    </ActionTooltip>
  );
}
