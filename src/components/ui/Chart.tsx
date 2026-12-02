'use client';

// One chart style for the app: bars in --chart-1 on a quiet grid, with a
// screen-reader table carrying the same numbers.
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';

export interface BarDatum {
  key: string;
  /** Short label under the bar ("Sen", "12", "Jan"). */
  label: string;
  /** Null = no data (drawn as an empty slot, not as zero). */
  value: number | null;
  /** Full label for the tooltip and the table ("Senin, 30 Nov"). */
  title?: string;
}

export interface BarChartProps {
  data: BarDatum[];
  /** Describes the chart for screen readers. */
  label: string;
  /** Top of the scale; defaults to the largest value. */
  max?: number;
  format?: (value: number) => string;
  /** Highlights one bar (today, the selected day). */
  highlight?: string;
  className?: string;
}

export function BarChart({ data, label, max, format = String, highlight, className }: BarChartProps) {
  const t = useT();
  const top = max ?? Math.max(1, ...data.map((d) => d.value ?? 0));
  // Keep labels readable: at most ~12 under the axis.
  const every = Math.max(1, Math.ceil(data.length / 12));
  return (
    <figure className={cn('w-full', className)}>
      <div aria-hidden="true" className="relative h-40 border-b border-border">
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
        <div className="relative flex h-full items-end gap-0.5 sm:gap-1">
          {data.map((d) => (
            <div key={d.key} className="flex h-full min-w-0 flex-1 items-end" title={`${d.title ?? d.label}: ${d.value === null ? t('ui_no_data') : format(d.value)}`}>
              {d.value !== null && (
                <div
                  className={cn('w-full rounded-t-sm', d.key === highlight ? 'bg-primary' : 'bg-chart-1/70')}
                  style={{ height: `${Math.max(d.value > 0 ? 2 : 0, Math.min(100, (d.value / top) * 100))}%` }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-1 flex gap-0.5 sm:gap-1">
        {data.map((d, i) => (
          <span key={d.key} className={cn('min-w-0 flex-1 truncate text-center text-caption', d.key === highlight ? 'font-semibold text-fg' : 'text-fg-muted')}>
            {i % every === 0 ? d.label : ''}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.title ?? d.label}</th>
              <td>{d.value === null ? t('ui_no_data') : format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
