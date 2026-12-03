'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId } from 'react';
import { m } from 'motion/react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { useAuth } from '@/lib/auth';
import { MODULES, NAV_GROUP_LABEL, moduleForPath, type AppModule, type NavGroup } from '@/lib/navigation';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { useModuleLinks } from './useNavigation';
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
      <div className="flex h-16 items-center justify-center gap-2 px-3 lg:justify-start lg:px-5">
        <Link href="/" className="flex items-center gap-2 rounded-md">
          <Logo compact className="lg:hidden" />
          <Logo className="hidden lg:flex" />
        </Link>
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
      </div>

      <nav aria-label={t('nav_main')} className="flex-1 overflow-y-auto no-scrollbar px-1 lg:px-3 py-2">
        {GROUPS.map((group) => {
          const items = MODULES.filter((m) => m.group === group);
          return (
            <div key={group} className={cn(group !== 'daily' && 'mt-4')}>
              {(group === 'plan' || group === 'life') && (
                <p className="hidden lg:block px-3.5 pb-1.5 text-caption font-medium text-fg-muted">{t(NAV_GROUP_LABEL[group])}</p>
              )}
              <ul className="space-y-1">{items.map(item)}</ul>
            </div>
          );
        })}
      </nav>

      <AccountRow />
    </aside>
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
