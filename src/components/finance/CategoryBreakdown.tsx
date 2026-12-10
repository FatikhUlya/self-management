'use client';

// "Ke mana uangnya": spending per category, against its limit when there is
// one, and against the period before. Bars with a limit are measured against
// the limit; bars without one show the share of all spending, so a category
// with no limit never looks "full".
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Icon } from '@/components/ui/Icon';
import { useI18n } from '@/lib/i18n/context';
import { formatMoney } from '@/lib/format';
import { categoryLabel, type PaceStatus } from '@/lib/data/tables/money';

export interface CategoryRow {
  category: string;
  amount: number;
  /** Same category in the period before. */
  previous: number;
  limit?: number;
  /** Pace of the limit (only when the limit belongs to the shown period). */
  status?: PaceStatus;
  /** Share of the shown period that has passed, 0–1, for the pace mark. */
  elapsed?: number;
}

const TONE: Record<PaceStatus, 'primary' | 'warning' | 'danger'> = { on_track: 'primary', fast: 'warning', over: 'danger' };

/** "12% more than Nov" with an arrow; spending going up is told, not alarmed. */
export function ChangeNote({ current, previous, period }: { current: number; previous: number; period: string }) {
  const { t } = useI18n();
  if (previous <= 0) return current > 0 ? <span>{t('fin_vs_prev_new', { period })}</span> : null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return <span>{t('fin_vs_prev_same', { period })}</span>;
  return (
    <span className="inline-flex items-start gap-1">
      <Icon name={pct > 0 ? 'arrowUpRight' : 'arrowDownRight'} size={14} className="mt-px shrink-0" />
      {t(pct > 0 ? 'fin_vs_prev_up' : 'fin_vs_prev_down', { pct: Math.abs(pct), period })}
    </span>
  );
}

export function CategoryBreakdown({ rows, previousLabel, showPaceMark }: { rows: CategoryRow[]; previousLabel: string; showPaceMark?: boolean }) {
  const { t, locale } = useI18n();
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return (
    <ul className="space-y-4">
      {rows.map((r) => {
        const label = categoryLabel(r.category, t);
        const share = total > 0 ? Math.round((r.amount / total) * 100) : 0;
        const left = r.limit !== undefined ? r.limit - r.amount : 0;
        return (
          <li key={r.category} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words text-fg">{label}</span>
              <span className="shrink-0 font-medium tabular-nums text-fg">{formatMoney(r.amount, locale)}</span>
            </div>
            <div className="relative">
              <ProgressBar
                hideLabel
                label={label}
                value={r.amount}
                max={r.limit || total || 1}
                tone={r.limit ? TONE[r.status ?? (r.amount > r.limit ? 'over' : 'on_track')] : 'primary'}
              />
              {showPaceMark && r.limit && r.elapsed !== undefined && r.elapsed > 0 && r.elapsed < 1 && (
                <span aria-hidden="true" className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-fg" style={{ left: `${r.elapsed * 100}%` }} />
              )}
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-caption text-fg-muted">
              <span className={r.limit && left < 0 ? 'text-danger' : undefined}>
                {r.limit
                  ? `${t('fin_hero_of', { limit: formatMoney(r.limit, locale) })} · ${left < 0 ? t('fin_over_by', { amount: formatMoney(-left, locale) }) : t('fin_left', { amount: formatMoney(left, locale) })}`
                  : `${t('fin_no_limit')} · ${t('fin_share_of_total', { pct: share })}`}
              </span>
              <ChangeNote current={r.amount} previous={r.previous} period={previousLabel} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
