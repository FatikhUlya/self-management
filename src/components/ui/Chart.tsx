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
  /** Draws a dashed line at this value (a daily goal). */
  target?: number;
  className?: string;
}

export function BarChart({ data, label, max, format = String, highlight, target, className }: BarChartProps) {
  const t = useT();
  const top = max ?? Math.max(1, target ?? 0, ...data.map((d) => d.value ?? 0));
  // Keep labels readable: at most ~12 under the axis.
  const every = Math.max(1, Math.ceil(data.length / 12));
  return (
    <figure className={cn('w-full', className)}>
      <div aria-hidden="true" className="relative h-40 border-b border-border">
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
        {target !== undefined && target > 0 && (
          <div className="absolute inset-x-0 z-10 border-t-2 border-dashed border-fg-muted" style={{ bottom: `${Math.min(100, (target / top) * 100)}%` }} />
        )}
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
          <span key={d.key} className={cn('flex min-w-0 flex-1 justify-center whitespace-nowrap text-caption', d.key === highlight ? 'font-semibold text-fg' : 'text-fg-muted')}>
            {i % every === 0 ? d.label : ''}
          </span>
        ))}
      </div>
      <div className="sr-only"><table>
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.title ?? d.label}</th>
              <td>{d.value === null ? t('ui_no_data') : format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}

export interface LinePoint {
  key: string;
  label: string;
  value: number;
  title?: string;
}

/**
 * A trend over time (body weight). Points are spaced by order, not by date;
 * the scale hugs the values so small changes stay visible.
 */
export function LineChart({ data, label, format = String, className }: { data: LinePoint[]; label: string; format?: (v: number) => string; className?: string }) {
  const t = useT();
  if (data.length === 0) return <p className="text-sm text-fg-muted">{t('ui_no_data')}</p>;
  const values = data.map((d) => d.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max((hi - lo) * 0.15, 0.5);
  const min = lo - pad;
  const range = hi + pad - min;
  const W = 100;
  const H = 40;
  const x = (i: number) => (data.length === 1 ? W / 2 : (i / (data.length - 1)) * W);
  const y = (v: number) => H - ((v - min) / range) * H;
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(d.value).toFixed(2)}`).join(' ');
  const every = Math.max(1, Math.ceil(data.length / 6));
  return (
    <figure className={cn('w-full', className)}>
      <div aria-hidden="true" className="relative h-40 border-b border-border">
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
        <span className="absolute left-0 top-0 text-caption text-fg-muted">{format(hi)}</span>
        <span className="absolute bottom-0 left-0 text-caption text-fg-muted">{format(lo)}</span>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible text-primary">
          <path d={path} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        {data.map((d, i) => (
          <span
            key={d.key}
            title={`${d.title ?? d.label}: ${format(d.value)}`}
            className="absolute h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-primary"
            style={{ left: `${x(i)}%`, bottom: `${((d.value - min) / range) * 100}%` }}
          />
        ))}
      </div>
      <div aria-hidden="true" className="relative mt-1 h-4">
        {data.map((d, i) =>
          i % every === 0 || i === data.length - 1 ? (
            <span
              key={d.key}
              className={cn('absolute whitespace-nowrap text-caption text-fg-muted', i === 0 ? '' : i === data.length - 1 ? '-translate-x-full' : '-translate-x-1/2')}
              style={{ left: `${x(i)}%` }}
            >
              {d.label}
            </span>
          ) : null,
        )}
      </div>
      <div className="sr-only"><table>
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.title ?? d.label}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}
