'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { m } from 'motion/react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { useAuth } from '@/lib/auth';
import { MODULES, NAV_GROUP_LABEL, moduleForPath, type AppModule, type NavGroup } from '@/lib/navigation';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { useModuleLinks } from './useNavigation';
import { SearchButton } from '@/components/search/Search';
import { useQuickAdd } from './QuickAdd';
import { Logo } from './Logo';

const GROUPS: NavGroup[] = ['daily', 'plan', 'life', 'system'];

/**
 * Navigation from 768px: an icon rail (768–1023) that becomes a full sidebar
 * at 1024px. Same items and order as the mobile "More" sheet.
 */
export function SideNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  const links = useModuleLinks();
  const active = moduleForPath(pathname);
  const { openMenu } = useQuickAdd();
  const pillId = useId();
  const navRef = useRef<HTMLElement>(null);
  const edges = useScrollEdges(navRef);

  const item = (m: AppModule) => {
    const isActive = active?.id === m.id;
    return (
      <li key={m.id}>
        <Link
          href={links[m.id]}
          aria-current={isActive ? 'page' : undefined}
          title={t(m.labelKey)}
          className={cn(
            'relative flex items-center rounded-lg transition-colors duration-fast lg:rounded-full',
            'flex-col justify-center gap-1 h-14 px-0 text-caption lg:flex-row lg:justify-start lg:gap-3 lg:h-10 lg:px-3.5 lg:text-sm',
            'short:h-12 lg:short:h-9 lg:tiny:h-8',
            isActive ? 'text-primary-fg font-medium' : 'text-fg-muted hover:bg-surface hover:text-fg',
          )}
        >
          {isActive && <Pill id={pillId} />}
          <Icon name={m.icon} size={20} className="relative shrink-0" />
          <span className="relative max-w-full truncate">{t(m.labelKey)}</span>
        </Link>
      </li>
    );
  };

  return (
    <aside className="hidden md:flex sticky top-0 h-dvh shrink-0 flex-col bg-canvas w-[var(--rail-w)] lg:w-[var(--sidebar-w)] z-nav">
      <div className="flex h-16 short:h-14 tiny:h-12 items-center justify-center gap-2 px-3 lg:justify-start lg:px-5">
        <Link href="/" className="flex items-center gap-2 rounded-md">
          <Logo compact className="lg:hidden" />
          <Logo className="hidden lg:flex" />
        </Link>
        <SearchButton className="ml-auto hidden lg:inline-flex" />
      </div>

      <div className="px-2 lg:px-3 pb-2">
        <button
          type="button"
          onClick={openMenu}
          title={t('qa_open')}
          className="flex w-full items-center justify-center gap-2 h-11 rounded-full bg-accent text-accent-fg font-medium text-sm hover:brightness-95"
        >
          <Icon name="plus" size={20} />
          <span className="hidden lg:inline">{t('qa_title')}</span>
          <span className="sr-only lg:hidden">{t('qa_title')}</span>
        </button>
        <SearchButton className="mt-1 w-full lg:hidden" />
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
      {/* Lenis scrolls the page, so the list keeps its own wheel. */}
      <nav ref={navRef} aria-label={t('nav_main')} data-lenis-prevent="" className="flex-1 overflow-y-auto no-scrollbar px-1 lg:px-3 py-2 short:py-1">
        {GROUPS.map((group) => {
          const items = MODULES.filter((m) => m.group === group);
          return (
            <div key={group} className={cn(group !== 'daily' && 'mt-4 short:mt-2 tiny:mt-1')}>
              {(group === 'plan' || group === 'life') && (
                <p className="hidden lg:block px-3.5 pb-1.5 short:pb-0.5 text-caption font-medium text-fg-muted">{t(NAV_GROUP_LABEL[group])}</p>
              )}
              <ul className="space-y-1 short:space-y-0">{items.map(item)}</ul>
            </div>
          );
        })}
      </nav>
      <Edge side="top" show={edges.top} />
      <Edge side="bottom" show={edges.bottom} />
      </div>

      <AccountRow />
    </aside>
  );
}

/** Whether a scroll area has more above or below what is shown. */
function useScrollEdges(ref: React.RefObject<HTMLElement>) {
  const [edges, setEdges] = useState({ top: false, bottom: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const top = el.scrollTop > 1;
      const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      setEdges((e) => (e.top === top && e.bottom === bottom ? e : { top, bottom }));
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', read);
      observer.disconnect();
    };
  }, [ref]);
  return edges;
}

/** Shadow at the edge of the list: there is more to scroll to. */
function Edge({ side, show }: { side: 'top' | 'bottom'; show: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-x-0 h-10 from-canvas to-transparent transition-opacity duration-base',
        side === 'top' ? 'top-0 border-t border-border-strong/40 bg-gradient-to-b' : 'bottom-0 border-b border-border-strong/40 bg-gradient-to-t',
        show ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}

/** The black active pill; slides to the new item on navigation. */
function Pill({ id }: { id: string }) {
  return <m.span layoutId={id} aria-hidden="true" className="absolute inset-0 rounded-lg bg-primary lg:rounded-full" />;
}

function AccountRow() {
  const { t } = useI18n();
  const { user, signOut, isDbConnected } = useAuth();
  const email: string | undefined = user?.email;
  const initial = (email?.[0] ?? 'L').toUpperCase();
  return (
    <div className="m-2 flex flex-col items-center gap-1 rounded-xl p-2 lg:m-3 lg:flex-row lg:gap-3 lg:border lg:border-border/70 lg:bg-surface lg:p-2.5 lg:shadow-sm">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-fg"
        title={email ?? t('nav_local_mode')}
      >
        {initial}
      </span>
      <span className="hidden lg:block min-w-0 flex-1">
        <span className="block truncate text-sm text-fg">{email ?? 'Life OS'}</span>
        {!isDbConnected && <span className="block truncate text-caption text-fg-muted">{t('nav_local_mode')}</span>}
      </span>
      {user && <IconButton icon="logOut" label={t('nav_sign_out')} size="sm" onClick={() => signOut()} />}
    </div>
  );
}
