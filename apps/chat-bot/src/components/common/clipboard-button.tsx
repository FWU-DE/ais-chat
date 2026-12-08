'use client';

import { CheckIcon, CopyIcon } from '@phosphor-icons/react';
import { Button } from '@ui/components/button';
import { ActionTooltip } from '@ui/components/tooltip';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import React from 'react';

import { cn } from '@/utils/tailwind';

import { useToast } from './toast';

type CopyToClipboardButtonProps = {
  text: string;
  getHtml?: () => string | undefined;
  className?: string;
  children?: ReactNode;
  variant?: ComponentProps<typeof Button>['variant'];
  size?: ComponentProps<typeof Button>['size'];
  'aria-label'?: string;
  /** Visible tooltip shown on hover and keyboard focus */
  tooltip?: string;
  defaultIcons?: boolean;
};

function supportsRichClipboard(clipboard: Clipboard | undefined): boolean {
  return (
    typeof clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined' &&
    (ClipboardItem.supports?.('text/html') ?? true)
  );
}

export default function CopyToClipboardButton({
  text,
  getHtml,
  className,
  children,
  variant = 'ghost',
  size = 'icon-round',
  'aria-label': ariaLabel,
  tooltip,
  defaultIcons = true,
}: CopyToClipboardButtonProps) {
  const toast = useToast();
  const t = useTranslations('common');
  const [isCopied, setIsCopied] = React.useState(false);

  React.useEffect(() => {
    if (!isCopied) {
      return;
    }

    const timeout = setTimeout(() => {
      setIsCopied(false);
    }, 2000);

    return () => {
      clearTimeout(timeout);
    };
  }, [isCopied]);

  const handleCopy = async () => {
    const clipboard = navigator.clipboard;
    const richClipboardAvailable = supportsRichClipboard(clipboard);
    try {
      const html = richClipboardAvailable ? getHtml?.() : undefined;
      if (html) {
        await clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          }),
        ]);
      } else {
        await clipboard.writeText(text);
      }
      setIsCopied(true);
      toast.success(t('copy-clipboard-success'));
    } catch {
      setIsCopied(false);
      toast.error(t('copy-clipboard-error'));
    }
  };

  const button = (
    <Button
      type="button"
      variant={variant}
      size={size}
      aria-label={ariaLabel ?? t('copy-clipboard')}
      data-testid="copy-to-clipboard"
      onClick={handleCopy}
      className="text-primary"
    >
      {defaultIcons &&
        (isCopied ? (
          <CheckIcon className={cn('size-4', className)} aria-hidden="true" />
        ) : (
          <CopyIcon className={cn('size-4', className)} aria-hidden="true" />
        ))}
      {children}
    </Button>
  );

  return tooltip ? <ActionTooltip label={tooltip}>{button}</ActionTooltip> : button;
}
