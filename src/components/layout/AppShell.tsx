'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { SmoothScroll } from '@/components/motion/SmoothScroll';
import { useReveal } from '@/components/motion/useReveal';
import { useI18n } from '@/lib/i18n/context';
import { habitLogsStore } from '@/lib/data/tables/habits';
import { notesStore } from '@/lib/data/tables/inbox';
import { SideNav } from './SideNav';
import { BottomNav } from './BottomNav';
import { SearchButton, SearchProvider } from '@/components/search/Search';
import { QuickAddFab, QuickAddProvider } from './QuickAdd';
import { Logo } from './Logo';

/**
 * The app frame: side navigation from 768px, bottom bar below it, the
 * global quick add, and one content column with the standard page padding.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const mainRef = useRef<HTMLElement>(null);
  useReveal(mainRef, pathname ?? '');
  // The iPhone Shortcuts check habits and add Inbox notes while the app sits in
  // the background: reload both when the app is shown again.
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState !== 'visible') return;
      for (const store of [habitLogsStore, notesStore]) if (store.getSnapshot().status === 'ready') void store.reload();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  // Public pages (feedback form, privacy policy) render without the app frame.
  if (pathname?.startsWith('/f/') || pathname === '/privacy') {
    return <div className="min-h-dvh w-full overflow-x-hidden">{children}</div>;
  }

  return (
    <QuickAddProvider>
    <SearchProvider>
      <SmoothScroll />
      {/* Soft lime light at the top of every page. Decoration only. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[560px] bg-[radial-gradient(55%_90%_at_75%_-10%,rgb(var(--accent)/0.28),transparent_70%)] dark:bg-[radial-gradient(55%_90%_at_75%_-10%,rgb(var(--accent)/0.12),transparent_70%)]"
      />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:shadow-md"
      >
        {t('nav_skip')}
      </a>
      <div className="flex min-h-dvh w-full">
        <SideNav />
        <main
          ref={mainRef}
          id="main"
          tabIndex={-1}
          className="min-w-0 flex-1 outline-none pb-[calc(var(--bottom-nav-h)+96px+env(safe-area-inset-bottom))] md:pb-12"
        >
          <div className="mx-auto w-full max-w-content px-4 pt-4 md:px-8 md:pt-8 pt-safe">
            {/* Phones: search is one tap away on every page. */}
            <div className="-mt-2 mb-1 flex items-center justify-between md:hidden">
              <Logo />
              <SearchButton className="-mr-2" />
            </div>
            {children}
          </div>
        </main>
      </div>
      <BottomNav />
      <QuickAddFab />
    </SearchProvider>
    </QuickAddProvider>
  );
}
