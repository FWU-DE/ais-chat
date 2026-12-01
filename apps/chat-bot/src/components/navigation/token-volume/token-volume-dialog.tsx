'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@ui/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@ui/components/dialog';
import { Skeleton } from '@ui/components/skeleton';
import { useTranslations } from 'next-intl';
import React from 'react';

import { getTokenVolumeAction } from '@/app/(authed)/(chat-bot)/actions';
import TokenPointsProgressBar from '@/components/token-points-progress-bar';

export function TokenVolumeDialog({
  open,
  onOpenChange,
  restoreFocusRef,
  daysUntilRenewal,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restoreFocusRef?: React.RefObject<HTMLElement | null>;
  daysUntilRenewal: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <TokenVolumeDialogContent
          restoreFocusRef={restoreFocusRef}
          daysUntilRenewal={daysUntilRenewal}
        />
      )}
    </Dialog>
  );
}

function TokenVolumeDialogContent({
  restoreFocusRef,
  daysUntilRenewal,
}: {
  restoreFocusRef?: React.RefObject<HTMLElement | null>;
  daysUntilRenewal: number;
}) {
  const t = useTranslations('token-volume');
  const tCommon = useTranslations('common');
  const {
    data: percentage,
    isPending,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['token-volume'],
    queryFn: async () => {
      const result = await getTokenVolumeAction();
      if (!result.success) {
        throw new Error(result.error.message);
      }
      return result.value;
    },
    // Do not retain a balance across openings; each opening loads current usage.
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  const isLoading = isPending || isFetching;

  return (
    <DialogContent
      className="inset-x-4 mx-auto min-h-68 w-auto max-w-100 translate-x-0 gap-0 overflow-y-auto rounded-2xl px-6 py-8 sm:px-10 sm:py-8"
      // Opened programmatically, so Radix has no trigger to restore focus to.
      onCloseAutoFocus={(event) => {
        if (!restoreFocusRef?.current) {
          return;
        }
        event.preventDefault();
        restoreFocusRef.current.focus();
      }}
    >
      <DialogHeader className="mb-6">
        <DialogTitle className="leading-6">{t('title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('description')}</DialogDescription>
      </DialogHeader>
      <div className="w-full max-w-76">
        <div aria-busy={isLoading}>
          {isLoading && (
            <div data-testid="token-volume-skeleton">
              <span className="sr-only" role="status">
                {t('loading')}
              </span>
              <TokenVolumeContent percentage={null} />
            </div>
          )}
          {!isLoading && isError && (
            <div className="flex flex-col gap-3" role="alert">
              <p className="text-base">{t('load-error')}</p>
              <div>
                <Button type="button" variant="outline" onClick={() => void refetch()}>
                  {t('retry')}
                </Button>
              </div>
            </div>
          )}
          {!isLoading && !isError && percentage !== undefined && (
            <TokenVolumeContent percentage={percentage} />
          )}
        </div>
        <p className="mt-2 text-center text-xs leading-6 text-foreground/70">
          {t('renewal-info', { days: daysUntilRenewal })}
        </p>
      </div>
      <DialogFooter className="mt-auto pt-8">
        <DialogClose asChild>
          <Button type="button" className="h-11 min-w-25 px-4">
            {tCommon('close')}
          </Button>
        </DialogClose>
      </DialogFooter>
    </DialogContent>
  );
}

function TokenVolumeContent({ percentage }: { percentage: number | null }) {
  const t = useTranslations('token-volume');

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-0.5">
        {percentage === null ? (
          <Skeleton className="h-4.5 w-10 rounded-xs" aria-hidden="true" />
        ) : (
          <span className="text-lg leading-4.5 font-semibold">{percentage}%</span>
        )}
        <span className="text-xs leading-4.5 text-foreground/70">{t('remaining')}</span>
      </div>
      {percentage === null ? (
        <Skeleton className="h-2.25 w-full rounded-xs" aria-hidden="true" />
      ) : (
        <TokenPointsProgressBar percentage={percentage} ariaLabel={t('remaining')} />
      )}
    </div>
  );
}
