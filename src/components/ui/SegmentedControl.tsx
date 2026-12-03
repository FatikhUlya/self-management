'use client';

import * as React from 'react';
import { m } from 'motion/react';
import { cn } from '@/lib/utils';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group, e.g. "Filter". */
  label: string;
  className?: string;
  fullWidth?: boolean;
}

/** 2–4 views or filters inside a page. Arrow keys move between options. */
export function SegmentedControl<T extends string>({ options, value, onChange, label, className, fullWidth }: SegmentedControlProps<T>) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const pillId = React.useId();
  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex max-w-full rounded-full border border-border bg-surface p-1 shadow-sm overflow-x-auto no-scrollbar', fullWidth && 'flex w-full', className)}
    >
      {options.map((o, i) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            // Nothing chosen yet: the first option takes the Tab stop.
            tabIndex={active || (i === 0 && !options.some((x) => x.value === value)) ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 h-8 text-sm font-medium coarse:min-h-10',
              'transition-colors duration-fast',
              fullWidth && 'flex-1',
              active ? 'text-primary-fg' : 'text-fg-muted hover:text-fg',
            )}
          >
            {active && <m.span layoutId={pillId} aria-hidden="true" className="absolute inset-0 rounded-full bg-primary" />}
            <span className="relative">{o.label}</span>
            {o.count !== undefined && (
              <span
                className={cn(
                  'relative min-w-5 rounded-full px-1.5 text-center tabular-nums text-caption',
                  active ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-fg-muted',
                )}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
