'use client';

import { DotsThreeIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@ui/components/dropdown-menu';
import { ActionTooltip } from '@ui/components/tooltip';
import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import React from 'react';

import { type UserAndContext } from '@/auth/types';
import type { ApplicationHeaderMenuItem } from '@/components/layout/application-header';

import { ProfileMenuContent } from './profile-menu-content';

export type ThreeDotsProfileMenuItem = ApplicationHeaderMenuItem;

export function ThreeDotsProfileMenu({
  customItems,
  userAndContext,
  onOpenSettings,
  onOpenTokenVolume,
  triggerRef,
}: {
  customItems?: ThreeDotsProfileMenuItem[];
  userAndContext?: UserAndContext;
  onOpenSettings?: () => void;
  onOpenTokenVolume?: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}) {
  const tCommon = useTranslations('common');
  const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);

  return (
    <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
      <ActionTooltip label={tCommon('more-actions')}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={triggerRef}
            variant="ghost"
            size="icon-round"
            type="button"
            aria-label={tCommon('more-actions')}
            className="text-primary"
          >
            <DotsThreeIcon weight="bold" className="size-6" />
          </Button>
        </DropdownMenuTrigger>
      </ActionTooltip>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="w-[256px] z-300 flex flex-col gap-2 px-2 py-2 rounded-enterprise-md shadow-dropdown"
      >
        {customItems?.map((item) => (
          <DropdownMenuItem
            key={item.id}
            disabled={item.disabled}
            onSelect={() => item.onSelect()}
            className="text-primary"
          >
            {item.icon !== undefined && item.icon}
            {item.label}
          </DropdownMenuItem>
        ))}
        {(customItems?.length ?? 0) > 0 && (
          <DropdownMenuSeparator className="border-gray-200 mx-2" />
        )}
        <ProfileMenuContent
          userAndContext={userAndContext}
          onOpenSettings={onOpenSettings}
          onOpenTokenVolume={onOpenTokenVolume}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
