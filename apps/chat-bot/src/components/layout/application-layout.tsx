'use client';

import type { InfoBanner } from '@shared/info-banners/info-banner';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';

import type { UserAndContext } from '@/auth/types';
import { HeaderExtensionProvider } from '@/components/hooks/use-header-extension';
import ActiveInfoBanners from '@/components/info-banners/active-info-banners';
import { ApplicationHeader } from '@/components/layout/application-header';
import { ChatOverlayRootContext } from '@/components/layout/chat-overlay-root-context';
import { MAIN_CONTENT_ID } from '@/components/navigation/skip-to-content-link';
import { useCustomPathname } from '@/hooks/use-custom-pathname';

export function ApplicationLayout({
  children,
  userAndContext,
  infoBanners,
  daysUntilRenewal,
}: {
  children: ReactNode;
  userAndContext?: UserAndContext;
  infoBanners?: InfoBanner[];
  daysUntilRenewal: number;
}) {
  const pathname = useCustomPathname();
  const mainScrollContainerRef = useRef<HTMLElement | null>(null);
  const [overlayRoot, setOverlayRoot] = useState<HTMLDivElement | null>(null);

  const overlayRootRef = useCallback((node: HTMLDivElement | null) => {
    setOverlayRoot(node);
  }, []);

  useEffect(() => {
    mainScrollContainerRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <HeaderExtensionProvider>
      <ChatOverlayRootContext value={overlayRoot}>
        <div className="relative flex flex-col h-dvh w-dvw overflow-hidden bg-background-2">
          {infoBanners !== undefined && <ActiveInfoBanners infoBanners={infoBanners} />}
          <ApplicationHeader userAndContext={userAndContext} daysUntilRenewal={daysUntilRenewal} />
          <div className="relative min-h-0 flex-1">
            <main
              id={MAIN_CONTENT_ID}
              tabIndex={-1}
              ref={mainScrollContainerRef}
              className="min-h-0 w-full mx-auto h-full overflow-auto focus:outline-none"
            >
              {children}
            </main>
            <div ref={overlayRootRef} className="pointer-events-none absolute inset-0" />
          </div>
        </div>
      </ChatOverlayRootContext>
    </HeaderExtensionProvider>
  );
}
