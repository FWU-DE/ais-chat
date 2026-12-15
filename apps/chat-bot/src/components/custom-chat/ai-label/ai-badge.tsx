import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { cn } from '@/utils/tailwind';

/**
 * Wraps an avatar and overlays an "AI" badge at its bottom-right corner if the chat is AI-simulated.
 */
export function AiBadge({
  isAiSimulated,
  children,
  size = 'sm',
  className,
}: {
  isAiSimulated: boolean;
  children: ReactNode;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const t = useTranslations('custom-chat.ai-label');

  if (!isAiSimulated) {
    return children;
  }

  return (
    <span className={cn('relative inline-flex', className)}>
      {children}
      <span
        data-testid="ai-badge"
        className={cn(
          'absolute flex items-center justify-center rounded-full border-2 border-white bg-gray-900 leading-none font-semibold text-white',
          size === 'sm'
            ? '-right-1 -bottom-1 size-5 text-[10px]'
            : 'right-1 bottom-1 size-9 text-sm',
        )}
      >
        <span aria-hidden="true">AI</span>
        <span className="sr-only">{t('ai-simulated')}</span>
      </span>
    </span>
  );
}
