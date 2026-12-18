import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import AiBadgeIcon from '@/assets/ai-badge.svg';
import { cn } from '@/utils/tailwind';

/**
 * Always wraps an avatar; overlays an "AI" badge at its bottom-right corner only if the chat is AI-simulated.
 * Pass `labelId` when an ancestor overrides its content's accessible name (e.g. a link with
 * `aria-label`), so the ancestor can reference the badge text via `aria-describedby`.
 */
export function AiBadge({
  isAiSimulated,
  children,
  size = 'sm',
  labelId,
  className,
}: {
  isAiSimulated: boolean;
  children: ReactNode;
  size?: 'sm' | 'lg';
  labelId?: string;
  className?: string;
}) {
  const t = useTranslations('custom-chat.ai-label');

  return (
    <div className={cn('relative inline-flex', className)}>
      {children}
      {isAiSimulated && (
        <span
          data-testid="ai-badge"
          className={cn(
            'absolute flex rounded-full border-2 border-white bg-white',
            size === 'sm' ? '-right-1 -bottom-1 size-5' : 'right-1 bottom-1 size-9',
          )}
        >
          <AiBadgeIcon aria-hidden="true" className="size-full" />
          <span id={labelId} className="sr-only">
            {t('ai-simulated')}
          </span>
        </span>
      )}
    </div>
  );
}
