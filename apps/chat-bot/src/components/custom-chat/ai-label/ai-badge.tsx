import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { cn } from '@/utils/tailwind';

/**
 * Wraps an avatar and overlays an "AI" badge at its bottom-right corner if the chat is AI-simulated.
 */
export function AiBadge({
  isAiSimulated,
  children,
  className,
}: {
  isAiSimulated: boolean;
  children: ReactNode;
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
        className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border border-white bg-gray-900 text-[10px] leading-none font-semibold text-white"
      >
        <span aria-hidden="true">AI</span>
        <span className="sr-only">{t('ai-simulated')}</span>
      </span>
    </span>
  );
}
