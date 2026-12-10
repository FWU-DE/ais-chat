import { useTranslations } from 'next-intl';

export const MAIN_CONTENT_ID = 'main-content';

/**
 * First focusable element of the page. Lets keyboard users skip the sidebar
 * with its navigation and chat history and jump directly to the main content.
 */
export function SkipToContentLink() {
  const t = useTranslations('common');

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-background focus:px-4 focus:py-2 focus:text-primary focus:shadow-dropdown focus:outline-none focus:ring-3 focus:ring-ring/50"
    >
      {t('skip-to-content')}
    </a>
  );
}
