import * as React from 'react';
import { cn } from '@/lib/utils';
import { Card } from './Card';

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  /** One short line under the value. */
  hint?: React.ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'danger';
  href?: string;
  className?: string;
}

const TONE = { default: 'text-fg', success: 'text-success', warning: 'text-warning', danger: 'text-danger' };

/** One number with its label, the number in light Outfit. Labels wrap; they are never cut off. */
export function StatCard({ label, value, unit, hint, tone = 'default', href, className }: StatCardProps) {
  return (
    <Card href={href} className={cn('min-w-0', className)}>
      <p className="text-sm text-fg-muted">{label}</p>
      <p className={cn('mt-2 font-display text-h1 font-light tabular-nums break-words', TONE[tone])}>
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-fg-muted">{unit}</span>}
      </p>
      {hint && <p className="mt-1 text-caption text-fg-muted">{hint}</p>}
    </Card>
  );
}
