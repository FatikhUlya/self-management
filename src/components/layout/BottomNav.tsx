'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { m } from 'motion/react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { useAuth } from '@/lib/auth';
import { MODULES, moduleForPath } from '@/lib/navigation';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { useModuleLinks } from './useNavigation';

/** Phones: Home, Tasks, Habits, Journal and "More" (all other modules). */
export function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const links = useModuleLinks();
  const active = moduleForPath(pathname);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const pillId = React.useId();

  React.useEffect(() => setMoreOpen(false), [pathname]);

  const barModules = MODULES.filter((m) => m.bottomBar);
  const moreModules = MODULES.filter((m) => !m.bottomBar);
  const moreActive = !!active && !active.bottomBar;

  const tab = (isActive: boolean) =>
    cn(
      'relative flex h-12 items-center justify-center gap-2 rounded-full text-sm transition-colors duration-fast',
      isActive ? 'px-4 font-medium text-primary-fg' : 'w-12 text-fg-muted hover:text-fg',
    );
  const content = (isActive: boolean, icon: string, label: string) => (
    <>
      {isActive && <m.span layoutId={pillId} aria-hidden="true" className="absolute inset-0 rounded-full bg-primary" />}
      <Icon name={icon} size={20} className="relative shrink-0" />
      <span className={cn('relative whitespace-nowrap', !isActive && 'sr-only')}>{label}</span>
    </>
  );

  return (
    <>
      <nav
        aria-label={t('nav_main')}
        className="md:hidden fixed inset-x-3 bottom-[calc(8px+env(safe-area-inset-bottom))] z-nav rounded-full bg-surface shadow-lg"
      >
        <ul className="flex h-[var(--bottom-nav-h)] items-center justify-between px-2">
          {barModules.map((m) => {
            const isActive = active?.id === m.id;
            return (
              <li key={m.id} className="flex">
                <Link href={links[m.id]} aria-current={isActive ? 'page' : undefined} className={tab(isActive)}>
                  {content(isActive, m.icon, t(m.labelKey))}
                </Link>
              </li>
            );
          })}
          <li className="flex">
            <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} className={tab(moreActive)}>
              {content(moreActive, 'grid', t('nav_more'))}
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
                    'flex h-20 flex-col items-center justify-center gap-1.5 rounded-lg border text-sm',
                    isActive ? 'border-primary bg-primary text-primary-fg font-medium' : 'border-border text-fg hover:bg-surface-2',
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
            className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-medium text-fg-muted hover:bg-surface-2"
          >
            <Icon name="logOut" size={18} />
            {t('nav_sign_out')}
          </button>
        )}
      </Sheet>
    </>
  );
}
