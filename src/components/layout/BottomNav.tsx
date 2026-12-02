'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { useLifeOS } from '@/lib/hooks/useLifeOSState';
import { MODULES, moduleForPath } from '@/lib/navigation';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { useModuleLinks } from './useNavigation';

/** Phones: Home, Tasks, Habits, Journal and "More" (all other modules). */
export function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  const { user, signOut } = useLifeOS();
  const links = useModuleLinks();
  const active = moduleForPath(pathname);
  const [moreOpen, setMoreOpen] = React.useState(false);

  React.useEffect(() => setMoreOpen(false), [pathname]);

  const barModules = MODULES.filter((m) => m.bottomBar);
  const moreModules = MODULES.filter((m) => !m.bottomBar);
  const moreActive = !!active && !active.bottomBar;

  const tab = (isActive: boolean) =>
    cn(
      'flex flex-1 flex-col items-center justify-center gap-0.5 min-w-0 h-full text-caption',
      isActive ? 'text-primary-text font-semibold' : 'text-fg-muted',
    );

  return (
    <>
      <nav
        aria-label={t('nav_main')}
        className="md:hidden fixed inset-x-0 bottom-0 z-nav border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="flex h-[var(--bottom-nav-h)] items-stretch">
          {barModules.map((m) => {
            const isActive = active?.id === m.id;
            return (
              <li key={m.id} className="flex flex-1">
                <Link href={links[m.id]} aria-current={isActive ? 'page' : undefined} className={tab(isActive)}>
                  <span className={cn('flex h-7 w-14 items-center justify-center rounded-full', isActive && 'bg-primary-soft')}>
                    <Icon name={m.icon} size={22} />
                  </span>
                  <span className="max-w-full truncate px-1">{t(m.labelKey)}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex flex-1">
            <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} className={tab(moreActive)}>
              <span className={cn('flex h-7 w-14 items-center justify-center rounded-full', moreActive && 'bg-primary-soft')}>
                <Icon name="grid" size={22} />
              </span>
              <span>{t('nav_more')}</span>
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t('nav_more')}>
        <ul className="grid grid-cols-3 gap-2">
          {moreModules.map((m) => {
            const isActive = active?.id === m.id;
            return (
              <li key={m.id}>
                <Link
                  href={links[m.id]}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex h-20 flex-col items-center justify-center gap-1.5 rounded-md border text-sm',
                    isActive ? 'border-primary bg-primary-soft text-primary-text font-semibold' : 'border-border text-fg hover:bg-surface-2',
                  )}
                >
                  <Icon name={m.icon} size={22} />
                  {t(m.labelKey)}
                </Link>
              </li>
            );
          })}
        </ul>
        {user && (
          <button
            type="button"
            onClick={() => signOut()}
            className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-medium text-fg-muted hover:bg-surface-2"
          >
            <Icon name="logOut" size={18} />
            {t('nav_sign_out')}
          </button>
        )}
      </Sheet>
    </>
  );
}
