'use client';

// Every day of a month at a glance: one square per day, filled deeper the
// more was spent. A real table, so screen readers get each day and amount.
import { useI18n } from '@/lib/i18n/context';
import { diffDays, formatDate, monthGrid } from '@/lib/date';
import { formatMoney, formatMoneyCompact } from '@/lib/format';
import { cn } from '@/lib/utils';

// Lime is a fill here; text on it stays ink from the middle level up.
const LEVEL = ['bg-surface-2 text-fg-muted', 'bg-accent/30 text-fg', 'bg-accent/55 text-accent-fg', 'bg-accent/80 text-accent-fg', 'bg-accent text-accent-fg'];

export interface SpendingCalendarProps {
  /** Any date in the month. */
  month: string;
  start: string;
  end: string;
  daily: Map<string, number>;
  today: string;
}

export function SpendingCalendar({ month, start, end, daily, today }: SpendingCalendarProps) {
  const { t, locale } = useI18n();
  const grid = monthGrid(month);
  const weeks = Array.from({ length: 6 }, (_, w) => grid.slice(w * 7, w * 7 + 7)).filter((week) => week.some((d) => d >= start && d <= end));
  const max = Math.max(0, ...Array.from(daily.values()));
  const level = (v: number) => (v <= 0 || max <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)));
  const last = today < end ? today : end;
  const days = today < start ? 0 : diffDays(start, last) + 1;
  const total = Array.from(daily.values()).reduce((s, v) => s + v, 0);

  return (
    <div className="space-y-3">
      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">{t('fin_daily_title')}</caption>
        <thead>
          <tr>
            {grid.slice(0, 7).map((d) => (
              <th key={d} scope="col" className="text-caption font-normal text-fg-muted">
                <span aria-hidden="true">{formatDate(d, locale, 'weekdayNarrow')}</span>
                <span className="sr-only">{formatDate(d, locale, 'weekday')}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                if (d < start || d > end) return <td key={d} />;
                const v = daily.get(d) ?? 0;
                const future = d > today;
                const text = `${formatDate(d, locale, 'long')}: ${v > 0 ? formatMoney(v, locale) : t('fin_daily_none')}`;
                return (
                  <td key={d} title={future ? undefined : text} className="p-0">
                    <div
                      className={cn(
                        'flex aspect-square max-h-14 w-full flex-col items-center justify-center rounded-md text-caption tabular-nums',
                        future ? 'border border-dashed border-border text-fg-muted' : LEVEL[level(v)],
                        d === today && 'ring-2 ring-primary ring-offset-1 ring-offset-surface',
                      )}
                    >
                      <span aria-hidden="true">{Number(d.slice(8))}</span>
                      {v > 0 && <span aria-hidden="true" className="hidden font-medium sm:block">{formatMoneyCompact(v, locale).replace(/^Rp\s?/, '')}</span>}
                      <span className="sr-only">{future ? formatDate(d, locale, 'long') : text}</span>
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-fg-muted">
        <span>{days > 0 ? t('fin_daily_avg', { amount: formatMoney(total / days, locale) }) : ''}</span>
        <span className="flex items-center gap-1" aria-hidden="true">
          {t('fin_daily_less')}
          {LEVEL.map((c, i) => <span key={i} className={cn('h-3 w-3 rounded-sm', c)} />)}
          {t('fin_daily_more')}
        </span>
      </div>
    </div>
  );
}
