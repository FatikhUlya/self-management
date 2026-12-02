'use client';

import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { NotificationBanner } from '@/components/ui/NotificationBanner';
import { LinkSync } from '@/lib/hooks/useLinks';
import { SideNav } from './SideNav';
import { BottomNav } from './BottomNav';
import { QuickAddFab, QuickAddProvider } from './QuickAdd';

/**
 * The app frame: side navigation from 768px, bottom bar below it, the
 * global quick add, and one content column with the standard page padding.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useI18n();

  // Public pages (feedback form) render without the app frame.
  if (pathname?.startsWith('/f/')) {
    return <div className="min-h-dvh w-full overflow-x-hidden">{children}</div>;
  }

  return (
    <QuickAddProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:shadow-md"
      >
        {t('nav_skip')}
      </a>
      <div className="flex min-h-dvh w-full">
        <SideNav />
        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 flex-1 outline-none pb-[calc(var(--bottom-nav-h)+96px+env(safe-area-inset-bottom))] md:pb-12"
        >
          <NotificationBanner />
          <div className="mx-auto w-full max-w-content px-4 pt-4 md:px-8 md:pt-8 pt-safe">{children}</div>
        </main>
      </div>
      <BottomNav />
      <QuickAddFab />
      <LinkSync />
    </QuickAddProvider>
  );
}
