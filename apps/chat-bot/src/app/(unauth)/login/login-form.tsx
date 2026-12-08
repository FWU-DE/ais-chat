'use client';

import { Button } from '@ui/components/button';
import { useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useTranslations } from 'next-intl';

import LogoWithName from '@/assets/logo-with-name.svg';
import { getSafeCallbackUrl } from '@/auth/callback-url';

import SharedChatLoginForm from '../../(authed)/(chat-bot)/learning-scenarios/_components/shared-chat-login-form';

export default function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = getSafeCallbackUrl(searchParams.get('callbackUrl'));

  const tCommon = useTranslations('common');
  const tLogin = useTranslations('common.login');

  return (
    <main className="w-full flex flex-col justify-center items-center max-w-72 mx-auto py-4 h-full">
      <h1 className="sr-only">{tCommon('page-titles.login')}</h1>
      <div className="my-auto flex flex-col items-center w-full">
        <LogoWithName
          className="text-primary my-8 sm:my-16 h-13"
          role="img"
          aria-label={tCommon('ais-chat-logo')}
        />
        <SharedChatLoginForm />
        <div className="flex gap-2 items-center w-full justify-center py-8">
          <hr className="grow border-t border-gray-200" />
          <span className="text-sm text-gray-200">{tLogin('or')}</span>
          <hr className="grow border-t border-gray-200" />
        </div>
        <h2 className="sr-only">{tLogin('more-options')}</h2>
        <Button
          variant="outline"
          size="xl"
          className="w-full"
          onClick={() => signIn('vidis', { callbackUrl })}
          data-testid="vidis-login-button"
        >
          {tLogin('vidis-login')}
        </Button>
      </div>
    </main>
  );
}
