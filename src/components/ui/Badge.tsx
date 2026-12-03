import * as React from 'react';
import { cn } from '@/lib/utils';

/** accent: lime fill for "done" or "now". Keep it to one or two per screen. */
export type BadgeTone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'danger';

/** @deprecated old tone and variant names, mapped until the last old page is rebuilt. */
type LegacyTone = 'teal' | 'indigo' | 'amber' | 'rose' | 'green' | 'gray' | 'blue' | 'purple';
type LegacyVariant = 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning';

const TONE: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-fg-muted',
  primary: 'bg-primary-soft text-primary-text',
  accent: 'bg-accent text-accent-fg',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

const LEGACY: Record<LegacyTone | LegacyVariant, BadgeTone> = {
  teal: 'success', green: 'success', success: 'success',
  amber: 'warning', warning: 'warning',
  rose: 'danger', destructive: 'danger',
  indigo: 'primary', blue: 'primary', purple: 'primary', default: 'primary',
  gray: 'neutral', secondary: 'neutral', outline: 'neutral',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone | LegacyTone;
  /** @deprecated use tone */
  variant?: LegacyVariant | null;
}

/** Short status label: priority, category, state. */
export function Badge({ tone, variant, className, children, ...props }: BadgeProps) {
  const key = tone ?? variant ?? 'neutral';
  const resolved: BadgeTone = key in TONE ? (key as BadgeTone) : LEGACY[key as LegacyTone];
  return (
    <span
      className={cn('inline-flex items-center gap-1 h-6 rounded-full px-2.5 text-caption font-medium whitespace-nowrap', TONE[resolved], className)}
      {...props}
    >
      {children}
    </span>
  );
}
