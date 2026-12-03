'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface RatingProps {
  /** 1–5, or null when not rated yet. */
  value: number | null;
  onChange: (value: number | null) => void;
  /** Accessible name, e.g. "Mood". */
  label: string;
  /** Meaning of 1…5, shown next to the choice ("Buruk" … "Sangat baik"). */
  levels: [string, string, string, string, string];
  className?: string;
}

/** A 1–5 scale. Tapping the chosen value again clears it. Arrow keys move. */
export function Rating({ value, onChange, label, levels, className }: RatingProps) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.min(4, Math.max(0, i + step));
    onChange(next + 1);
    refs.current[next]?.focus();
  };
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <div role="radiogroup" aria-label={label} className="flex gap-1.5">
        {levels.map((text, i) => {
          const n = i + 1;
          const active = value === n;
          return (
            <button
              key={n}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${n} – ${text}`}
              tabIndex={active || (value === null && i === 0) ? 0 : -1}
              onKeyDown={(e) => onKeyDown(e, i)}
              onClick={() => onChange(active ? null : n)}
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-full border text-base font-medium tabular-nums transition-colors duration-fast',
                active ? 'border-primary bg-primary text-primary-fg' : 'border-border-strong text-fg hover:bg-surface-2',
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
      <span className="text-sm text-fg-muted" aria-hidden="true">
        {value ? levels[value - 1] : ''}
      </span>
    </div>
  );
}
