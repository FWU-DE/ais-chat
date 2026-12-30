'use client';

import { CoinsIcon, ShootingStarIcon, SignOutIcon } from '@phosphor-icons/react';
import { DropdownMenuItem, DropdownMenuSeparator } from '@ui/components/dropdown-menu';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { type UserAndContext } from '@/auth/types';
import { SettingsMenuItem } from '@/components/settings/settings-dialog';

import { IMPRESSUM_URL, PRIVACY_POLICY_URL, RELEASE_NOTES_URL, TERMS_OF_USE_URL } from './const';

async function logout() {
  // Full page navigation is required so the browser follows the route handler's redirect after clearing the session cookie.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign('/api/auth/logout');
}

export function ProfileMenuContent({
  userAndContext,
  onOpenSettings,
  onOpenTokenVolume,
}: {
  userAndContext?: UserAndContext;
  onOpenSettings?: () => void;
  onOpenTokenVolume?: () => void;
}) {
  const tCommon = useTranslations('common');
  const tLegal = useTranslations('legal');
  const tTokenVolume = useTranslations('token-volume');

  return (
    <>
      {userAndContext !== undefined && (
        <>
          {onOpenTokenVolume !== undefined && (
            <DropdownMenuItem
              key="profile-menu-token-volume"
              onSelect={onOpenTokenVolume}
              className="cursor-pointer text-primary"
            >
              <CoinsIcon />
              {tTokenVolume('menu-label')}
            </DropdownMenuItem>
          )}
          {onOpenSettings !== undefined && <SettingsMenuItem onSelect={onOpenSettings} />}
          <DropdownMenuItem
            key="profile-menu-release-notes"
            asChild
            className="cursor-pointer text-primary"
          >
            <Link
              href={RELEASE_NOTES_URL}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ShootingStarIcon />
              {tCommon('release-notes')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            key="profile-menu-logout"
            onSelect={logout}
            className="cursor-pointer text-primary"
          >
            <SignOutIcon />
            {tCommon('logout')}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="mx-2 my-0" />
        </>
      )}
      <DropdownMenuItem asChild className="cursor-pointer px-2 py-1.5 text-xs text-foreground/70">
        <Link href={PRIVACY_POLICY_URL} prefetch={false} target="_blank" rel="noopener noreferrer">
          {tLegal('privacy-policy')}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild className="cursor-pointer px-2 py-1.5 text-xs text-foreground/70">
        <Link href={IMPRESSUM_URL} prefetch={false} target="_blank" rel="noopener noreferrer">
          {tLegal('imprint')}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild className="cursor-pointer px-2 py-1.5 text-xs text-foreground/70">
        <Link href={TERMS_OF_USE_URL} prefetch={false} target="_blank" rel="noopener noreferrer">
          {tLegal('terms-of-use')}
        </Link>
      </DropdownMenuItem>
    </>
  );
}
