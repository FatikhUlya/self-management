'use client';

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Menu, type MenuAction } from './Menu';

export interface ListItemProps {
  title: React.ReactNode;
  /** Second line: project, date, category … */
  meta?: React.ReactNode;
  /** Left: a Checkbox or an icon. */
  leading?: React.ReactNode;
  /** Right: an amount, a badge, a small control. */
  trailing?: React.ReactNode;
  /** ⋯ menu (Edit, Delete). Always visible, never hover-only. */
  actions?: MenuAction[];
  /** Opens the item (usually the edit sheet). */
  onClick?: () => void;
  /** Opens a page instead (a detail page). */
  href?: string;
  /** Dims and strikes the title (done items). */
  done?: boolean;
  className?: string;
}

/** One row of any list: tasks, transactions, notes, entries. */
export function ListItem({ title, meta, leading, trailing, actions, onClick, href, done, className }: ListItemProps) {
  const body = (
    <div className="min-w-0 flex-1 py-2.5">
      <p className={cn('text-base text-fg break-words', done && 'text-fg-muted line-through')}>{title}</p>
      {meta && <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted">{meta}</div>}
    </div>
  );
  return (
    <li className={cn('flex min-h-14 items-center gap-3 px-3 md:px-4', (onClick || href) && 'hover:bg-surface-2/60', className)}>
      {leading && <div className="flex shrink-0 items-center">{leading}</div>}
      {href ? (
        <Link href={href} className="min-w-0 flex-1 rounded-sm focus-visible:outline-offset-0">
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className="min-w-0 flex-1 text-left rounded-sm focus-visible:outline-offset-0">
          {body}
        </button>
      ) : (
        body
      )}
      {trailing && <div className="shrink-0 text-right">{trailing}</div>}
      {actions && actions.length > 0 && <Menu actions={actions} />}
    </li>
  );
}

/** Wraps ListItems in a card with dividers. */
export function List({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <ul aria-label={label} data-reveal="" className={cn('divide-y divide-border overflow-hidden rounded-xl border border-border/60 bg-surface shadow-sm', className)}>
      {children}
    </ul>
  );
}

/** A labelled group of rows: "Today", "Overdue", "Wed, 2 Dec". */
export function ListSection({ title, meta, children }: { title: React.ReactNode; meta?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-sm font-medium text-fg-muted">{title}</h2>
        {meta && <span className="text-sm tabular-nums text-fg-muted">{meta}</span>}
      </div>
      {children}
    </section>
  );
}
