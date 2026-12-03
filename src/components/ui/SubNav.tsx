'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId } from 'react';
import { m } from 'motion/react';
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
  const pillId = useId();
  // The longest matching href wins, so /tasks does not stay active on /tasks/projects.
  const active = items
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label} className="-mx-4 md:mx-0">
      <ul className="flex gap-1 overflow-x-auto no-scrollbar px-4 py-1 md:px-0">
        {items.map((item) => {
          const isActive = item.href === active;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-fast coarse:min-h-11',
                  isActive ? 'text-primary-fg' : 'text-fg-muted hover:bg-surface hover:text-fg',
                )}
              >
                {isActive && <m.span layoutId={pillId} aria-hidden="true" className="absolute inset-0 rounded-full bg-primary" />}
                <span className="relative">{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span
                    className={cn(
                      'relative min-w-5 rounded-full px-1.5 text-center text-caption tabular-nums',
                      isActive ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-fg-muted',
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
