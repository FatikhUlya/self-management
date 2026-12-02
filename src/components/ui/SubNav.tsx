'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export interface SubNavItem {
  href: string;
  label: string;
  count?: number;
}

/**
 * The sub-pages of a module, right under the page header. Same on every
 * screen size; scrolls sideways on phones. Each tab is a URL.
 */
export function SubNav({ items, label }: { items: SubNavItem[]; label: string }) {
  const pathname = usePathname() ?? '';
  // The longest matching href wins, so /tasks does not stay active on /tasks/projects.
  const active = items
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label} className="-mx-4 md:mx-0 border-b border-border">
      <ul className="flex gap-1 overflow-x-auto no-scrollbar px-4 md:px-0">
        {items.map((item) => {
          const isActive = item.href === active;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative inline-flex h-11 items-center gap-1.5 px-3 text-sm font-medium whitespace-nowrap transition-colors duration-fast',
                  isActive ? 'text-primary-text' : 'text-fg-muted hover:text-fg',
                  'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full',
                  isActive ? 'after:bg-primary' : 'after:bg-transparent',
                )}
              >
                {item.label}
                {item.count !== undefined && item.count > 0 && (
                  <span className="rounded-sm bg-surface-2 px-1.5 text-caption tabular-nums text-fg-muted">{item.count}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
