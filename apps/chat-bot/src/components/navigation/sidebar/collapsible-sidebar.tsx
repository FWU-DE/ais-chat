'use client';

import { useSidebar } from '@ais-chat/ui/components/sidebar';
import { PlusSquareIcon, SidebarSimpleIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { LabelTooltip } from '@ui/components/tooltip';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

import { useRestoreFocusOnToggle } from '@/components/hooks/use-restore-focus-on-toggle';

export function ToggleSidebarButton({ forceVisibility = false }: { forceVisibility?: boolean }) {
  const { toggleSidebar, open, isMobile, openMobile } = useSidebar();
  const isOpen = isMobile ? openMobile : open;
  const t = useTranslations('common');
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Move the focus back to this button after the sidebar was closed
  useRestoreFocusOnToggle({ ref: buttonRef, isOpen, focusWhenOpen: false });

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
