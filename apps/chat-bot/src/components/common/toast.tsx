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

export const TOAST_DURATION_MS = 13000;

type ToastType = 'success' | 'error';

const ToastContext = React.createContext<ToastContextType | undefined>(undefined);

export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations('common');
  const [open, setOpen] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [type, setType] = React.useState<ToastType>('success');
  // Changing the key remounts the toast, which restarts its timer when a new message arrives
  const [toastKey, setToastKey] = React.useState(0);

  const showToast = (msg: string, toastType: ToastType) => {
    setMessage(msg);
    setType(toastType);
    setToastKey((key) => key + 1);
    setOpen(true);
  };

  const toast = {
    success: (msg: string) => showToast(msg, 'success'),
    error: (msg: string) => showToast(msg, 'error'),
  };

  return (
    <ToastContext value={toast}>
      <Toast.Provider swipeDirection="right">
        {children}
        <Toast.Root
          key={toastKey}
          open={open}
          onOpenChange={setOpen}
          // Error messages stay visible until they are closed by the user, normal messages for TOAST_DURATION_MS
          // Can be closed with the X button or Esc. Screenreader is interrupted when an error is thrown, otherwise
          // not. The original reading can be continued afterwards
          duration={type === 'error' ? Infinity : TOAST_DURATION_MS}
          type={type === 'error' ? 'foreground' : 'background'}
          className={cn(
            'flex items-start gap-2 bg-white',
            'data-[state=closed]:animate-hide',
            'data-[state=open]:animate-slideIn',
            'data-[swipe=end]:animate-swipeOut',
            'rounded-enterprise-md shadow-dropdown',
          )}
        >
          <Toast.Title className="flex flex-1 items-center gap-4 py-6 pl-6 text-dark-gray">
            {type === 'success' && (
              <CheckIcon className="w-10 h-10 shrink-0 text-success" aria-hidden="true" />
            )}
            {type === 'error' && (
              <DangerIcon className="w-10 h-10 shrink-0 text-coral" aria-hidden="true" />
            )}
            <span className="whitespace-pre-line">{message}</span>
          </Toast.Title>
          <Toast.Close
            aria-label={t('close')}
            data-testid="toast-close-button"
            className="m-2 shrink-0 rounded-full p-2 text-dark-gray outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <XIcon className="size-5" aria-hidden="true" />
          </Toast.Close>
        </Toast.Root>
        <Toast.Viewport className="fixed top-0 right-0 z-2147483647 m-0 flex w-[390px] max-w-[100vw] list-none flex-col gap-2.5 p-(--viewport-padding) outline-hidden [--viewport-padding:25px]" />
      </Toast.Provider>
    </ToastContext>
  );
}
