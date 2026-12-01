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

type TokenVolume = {
  usedBudgetInCent: number;
  maxBudgetInCent: number;
  daysUntilRenewal: number;
};

export function TokenVolumeDialog({
  open,
  onOpenChange,
  restoreFocusRef,
  initialDaysUntilRenewal,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restoreFocusRef?: React.RefObject<HTMLElement | null>;
  initialDaysUntilRenewal: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <TokenVolumeDialogContent
          restoreFocusRef={restoreFocusRef}
          initialDaysUntilRenewal={initialDaysUntilRenewal}
        />
      )}
    </Dialog>
  );
}

function TokenVolumeDialogContent({
  restoreFocusRef,
  initialDaysUntilRenewal,
}: {
  restoreFocusRef?: React.RefObject<HTMLElement | null>;
  initialDaysUntilRenewal: number;
}) {
  const t = useTranslations('token-volume');
  const tCommon = useTranslations('common');
  const {
    data: tokenVolume,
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
      className="min-h-[272px] max-w-[min(398px,calc(100%-2rem))] gap-0 overflow-y-auto rounded-[20px] px-6 pt-[30px] pb-8 sm:px-10 sm:pt-[30px] sm:pb-8"
      // Opened programmatically, so Radix has no trigger to restore focus to.
      onCloseAutoFocus={(event) => {
        if (!restoreFocusRef?.current) {
          return;
        }
        event.preventDefault();
        restoreFocusRef.current.focus();
      }}
    >
      <DialogHeader className="mb-[26px]">
        <DialogTitle className="leading-[23px]">{t('title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('description')}</DialogDescription>
      </DialogHeader>
      <div className="w-full max-w-[304px]">
        <div aria-busy={isLoading}>
          {isLoading && (
            <div data-testid="token-volume-skeleton">
              <span className="sr-only" role="status">
                {t('loading')}
              </span>
              <TokenVolumeContent value={null} />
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
          {!isLoading && !isError && tokenVolume && <TokenVolumeContent value={tokenVolume} />}
        </div>
        <p className="mt-[7px] text-center text-xs leading-[23px] text-foreground/70">
          {t('renewal-info', {
            days: tokenVolume?.daysUntilRenewal ?? initialDaysUntilRenewal,
          })}
        </p>
      </div>
      <DialogFooter className="mt-auto pt-[34px]">
        <DialogClose asChild>
          <Button type="button" className="h-11 min-w-[101px] px-4">
            {tCommon('close')}
          </Button>
        </DialogClose>
      </DialogFooter>
    </DialogContent>
  );
}

function TokenVolumeContent({ value }: { value: TokenVolume | null }) {
  const t = useTranslations('token-volume');
  const remainingPercentage =
    value !== null && value.maxBudgetInCent > 0
      ? 100 - (value.usedBudgetInCent / value.maxBudgetInCent) * 100
      : 0;
  const displayedPercentage = Number.isFinite(remainingPercentage)
    ? Math.min(Math.max(Math.floor(remainingPercentage), 0), 100)
    : 0;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-0.5">
        {value === null ? (
          <Skeleton className="h-[18px] w-10 rounded-[2px]" aria-hidden="true" />
        ) : (
          <span className="text-lg leading-[18px] font-semibold">{displayedPercentage}%</span>
        )}
        <span className="text-xs leading-[18px] text-foreground/70">{t('remaining')}</span>
      </div>
      {value === null ? (
        <Skeleton className="h-[9px] w-full rounded-[2px]" aria-hidden="true" />
      ) : (
        <TokenPointsProgressBar percentage={displayedPercentage} ariaLabel={t('remaining')} />
      )}
    </div>
  );
}
