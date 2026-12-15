import { useTranslations } from 'next-intl';

import { cn } from '@/utils/tailwind';

export function AiTextLabel({ className }: { className?: string }) {
  const t = useTranslations('custom-chat.ai-label');

  return (
    <span
      data-testid="ai-text-label"
      className={cn(
        'block text-xs font-medium tracking-wider text-muted-foreground uppercase',
        className,
      )}
    >
      {t('ai-simulated')}
    </span>
  );
}
