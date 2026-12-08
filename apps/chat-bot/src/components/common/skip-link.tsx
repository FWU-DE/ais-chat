import { useTranslations } from 'next-intl';

export const MAIN_CONTENT_ID = 'main-content';

/**
 * Visually hidden link that becomes visible on keyboard focus and lets users
 * skip the sidebar and header to jump directly to the main content.
 */
export function SkipLink() {
  const t = useTranslations('common');

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:outline-none focus:ring-3 focus:ring-ring/50"
    >
      {t('skip-to-content')}
    </a>
  );
}
