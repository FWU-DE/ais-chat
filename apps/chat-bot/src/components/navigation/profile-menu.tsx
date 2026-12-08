'use client';

import { Button } from '@ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@ui/components/dropdown-menu';
import { ActionTooltip } from '@ui/components/tooltip';
import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import React from 'react';

import { type UserAndContext } from '@/auth/types';
import { UserIcon } from '@/components/icons/user';

import { ProfileMenuContent } from './profile-menu-content';

export default function ProfileMenu({
  userAndContext,
  onOpenSettings,
  onOpenTokenVolume,
  triggerRef,
}: {
  userAndContext?: UserAndContext;
  onOpenSettings?: () => void;
  onOpenTokenVolume?: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations('common');
  const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);

  return (
    <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
      <ActionTooltip label={t('profile')}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={triggerRef}
            variant="ghost"
            size="icon-round"
            aria-label={t('profile-dropdown')}
            data-testid="profile-dropdown"
            className="text-primary"
          >
            <UserIcon className="size-8" />
          </Button>
        </DropdownMenuTrigger>
      </ActionTooltip>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="z-300 flex flex-col gap-2 py-2 w-[256px] rounded-enterprise-md mb-4 bg-popover shadow-dropdown"
      >
        <ProfileMenuContent
          userAndContext={userAndContext}
          onOpenSettings={onOpenSettings}
          onOpenTokenVolume={onOpenTokenVolume}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
