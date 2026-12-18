'use client';

import { ChatTextIcon, ImageSquareIcon } from '@phosphor-icons/react';
import { calculateShareSessionState } from '@shared/sharing/calculate-share-session-state';
import { Button } from '@ui/components/button';
import { Chip } from '@ui/components/chip';
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui/components/tooltip';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import CountDownTimer from '@/app/(authed)/(chat-bot)/learning-scenarios/_components/count-down';
import AvatarPicture from '@/components/common/avatar-picture';
import { FavoriteButton } from '@/components/common/favorite-button';
import { AiBadge } from '@/components/custom-chat/ai-label/ai-badge';
import { cn } from '@/utils/tailwind';
import { truncateClassName } from '@/utils/tailwind/truncate';

type ShareInfo = {
  expiredAt: Date | null;
  maxUsageTimeLimit: number | null;
  manuallyStoppedAt?: Date | null;
};

type EntityCardProps = {
  name: string;
  description: string | null;
  avatarUrl: string | undefined;
  isAiSimulated: boolean;
  isOwned: boolean;
  href: string;
  chatHref?: string;
  shareInfo?: ShareInfo;
  isFavorite: boolean;
  onToggleFavorite: (isFavorite: boolean) => Promise<void>;
};

export default function EntityCard({
  name,
  description,
  avatarUrl,
  isAiSimulated,
  isOwned,
  href,
  chatHref,
  shareInfo,
  isFavorite,
  onToggleFavorite,
}: EntityCardProps) {
  const { timeLeftInSeconds, isExtendable } = shareInfo
    ? calculateShareSessionState(shareInfo)
    : { timeLeftInSeconds: -1, isExtendable: false };

  const t = useTranslations('entity-overview');
  const tCommon = useTranslations('common');

  const descriptionId = useId();
  const aiLabelId = useId();
  const hasAiBadge = isAiSimulated && Boolean(avatarUrl);
  const describedBy =
    [hasAiBadge ? aiLabelId : undefined, description ? descriptionId : undefined]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <div
      className="rounded-enterprise-md border flex items-center w-full hover:border-primary bg-card has-[[data-card-link]:focus-visible]:ring-2 has-[[data-card-link]:focus-visible]:ring-ring"
      data-testid="entity-card"
    >
      <Link
        href={href}
        prefetch={false}
        aria-label={name}
        aria-describedby={describedBy}
        data-card-link
        className="flex items-center gap-4 grow min-w-0 p-4 outline-none"
        data-testid="entity-link"
      >
        <figure className="w-15 h-15 bg-primary/7 rounded-full flex justify-center items-center shrink-0">
          {avatarUrl ? (
            <AiBadge isAiSimulated={isAiSimulated} labelId={aiLabelId}>
              <AvatarPicture
                src={avatarUrl}
                alt={tCommon('profile-picture')}
                variant="smallCircle"
              />
            </AiBadge>
          ) : (
            <ImageSquareIcon
              className="w-8 h-8 text-primary/30 "
              aria-hidden="true"
              weight="thin"
            />
          )}
        </figure>

        <div className="flex flex-col gap-1 text-left min-w-0">
          <div className="flex items-center gap-2">
            <h2 className={cn('font-medium leading-none py-0.5', truncateClassName)}>{name}</h2>
            {isOwned && (
              <Chip
                size="xs"
                label={t('badge-mine')}
                className="text-[11px] font-semibold uppercase tracking-wider"
              />
            )}
          </div>
          {description && (
            <span id={descriptionId} className={cn(truncateClassName, 'text-gray-600')}>
              {description}
            </span>
          )}
        </div>
      </Link>

      {isExtendable && (
        <CountDownTimer
          leftTimeInSeconds={timeLeftInSeconds}
          totalTimeInSeconds={(shareInfo?.maxUsageTimeLimit ?? 0) * 60}
          className={cn('shrink-0 text-sm min-w-0 px-2 py-1', !chatHref && 'mr-4')}
          stopWatchClassName="w-4 h-4"
        />
      )}

      <FavoriteButton
        isFavorite={isFavorite}
        onToggle={onToggleFavorite}
        className={cn('shrink-0', !chatHref && 'mr-4')}
      />

      {chatHref && (
        <Tooltip>
          <TooltipTrigger asChild disableKeyboardToggle>
            <Button
              asChild
              data-testid="chat-button"
              variant="ghost"
              size="icon-round"
              className="mr-4 ml-0"
            >
              <Link href={chatHref} prefetch={false} aria-label={tCommon('new-chat')}>
                <ChatTextIcon aria-hidden="true" className="size-6 text-primary" />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('chat')}</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
