import { Button } from '@ais-chat/ui/components/button';
import { useTranslations } from 'next-intl';

export const MAIN_CONTENT_ID = 'main-content';

/**
 * First focusable element of the page. Lets keyboard users skip the sidebar
 * with its navigation and chat history and jump directly to the main content.
 */
export function SkipToContentLink() {
  const t = useTranslations('common');

  return (
    <Button
      asChild
      variant="ghost"
      className="not-focus:sr-only fixed top-2 left-2 z-50 bg-background shadow-dropdown transition-none dark:hover:bg-muted"
    >
      <a href={`#${MAIN_CONTENT_ID}`}>{t('skip-to-content')}</a>
    </Button>
  );
}
