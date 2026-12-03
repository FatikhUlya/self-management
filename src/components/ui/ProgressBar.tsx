import { cn } from '@/lib/utils';

export interface ProgressBarProps {
  value: number;
  max?: number;
  /** Accessible name; shown above the bar unless hideLabel. */
  label?: string;
  /** Right side text, e.g. "3/5" or "62%". */
  detail?: string;
  hideLabel?: boolean;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
  className?: string;
  /** @deprecated ignored; use tone */
  colorClass?: string;
}

const TONE = { primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' };

/** The only progress indicator. */
export function ProgressBar({ value, max = 100, label, detail, hideLabel, tone = 'primary', className }: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={cn('w-full', className)}>
      {(label || detail) && !hideLabel && (
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
          {label && <span className="text-fg-muted">{label}</span>}
          {detail && <span className="tabular-nums text-fg">{detail}</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
      >
        <div className={cn('h-full rounded-full transition-[width] duration-slow ease-standard', TONE[tone])} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
