'use client';
import './toast.css';

import { XIcon } from '@phosphor-icons/react';
import * as Toast from '@radix-ui/react-toast';
import { useTranslations } from 'next-intl';
import React from 'react';

import { cn } from '@/utils/tailwind';

import CheckIcon from '../icons/check';
import DangerIcon from '../icons/danger';

export type ToastContextType = {
  success: (message: string) => void;
  error: (message: string) => void;
};

type ToastVariant = 'success' | 'error';

/** Success toasts close automatically after this duration; error toasts stay until dismissed. */
export const TOAST_DURATION_MS = 13000;

const ToastContext = React.createContext<ToastContextType | undefined>(undefined);

export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations('common.toast');
  const [open, setOpen] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [variant, setVariant] = React.useState<ToastVariant>('success');
  // Changing the key remounts the toast so a new message restarts Radix's auto-close timer
  const [toastKey, setToastKey] = React.useState(0);

  const showToast = (msg: string, toastVariant: ToastVariant) => {
    setMessage(msg);
    setVariant(toastVariant);
    setToastKey((key) => key + 1);
    setOpen(true);
  };

  const toast = {
    success: (msg: string) => showToast(msg, 'success'),
    error: (msg: string) => showToast(msg, 'error'),
  };

  const isError = variant === 'error';

  return (
    <ToastContext value={toast}>
      <Toast.Provider swipeDirection="right" duration={TOAST_DURATION_MS} label={t('region')}>
        {children}
        <Toast.Root
          key={toastKey}
          open={open}
          onOpenChange={setOpen}
          duration={isError ? Infinity : TOAST_DURATION_MS}
          type={isError ? 'foreground' : 'background'}
          className={cn(
            'grid grid-cols-[1fr_auto] items-start gap-x-2 bg-white',
            'data-[state=closed]:animate-hide',
            'data-[state=open]:animate-slideIn',
            'data-[swipe=end]:animate-swipeOut',
            'rounded-enterprise-md shadow-dropdown',
          )}
        >
          <div className="flex items-center p-6 pr-0 gap-4">
            {isError ? (
              <DangerIcon className="w-10 h-10 shrink-0 text-coral" aria-hidden="true" />
            ) : (
              <CheckIcon className="w-10 h-10 shrink-0 text-[#02A59B]" aria-hidden="true" />
            )}
            <Toast.Title className="text-dark-gray whitespace-pre-line">
              <span className="sr-only">{isError ? t('error-prefix') : t('success-prefix')} </span>
              {message}
            </Toast.Title>
          </div>
          <Toast.Close
            aria-label={t('close')}
            className="m-2 flex size-8 items-center justify-center rounded-full text-primary outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Toast.Close>
        </Toast.Root>
        <Toast.Viewport className="fixed top-0 right-0 z-2147483647 m-0 flex w-[390px] max-w-[100vw] list-none flex-col gap-2.5 p-(--viewport-padding) outline-hidden [--viewport-padding:25px]" />
      </Toast.Provider>
    </ToastContext>
  );
}
