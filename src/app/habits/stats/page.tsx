'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { BarChart, type BarDatum } from '@/components/ui/Chart';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { HabitsNav } from '@/components/habits/HabitsNav';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { addMonths, daysBetween, formatDate, todayISO } from '@/lib/date';
import { getPeriod, type PeriodType } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import { habitsStore, habitLogsStore, compareHabits, dayScore, indexLogs, rateIn, streakOf } from '@/lib/data/tables/habits';

const TYPES: PeriodType[] = ['week', 'month', 'quarter', 'year'];
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export default function HabitsStatsPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const [type, setType] = usePersistentState<PeriodType>('habits:stats:period', 'month', TYPES);
  const [anchor, setAnchor] = useState(today);
  const habits = useTable(habitsStore);
  const logs = useTable(habitLogsStore);

  const index = useMemo(() => indexLogs(logs.items), [logs.items]);
  const all = useMemo(() => [...habits.items].sort(compareHabits), [habits.items]);
  const period = getPeriod(type, anchor, locale);
  const last = period.end < today ? period.end : today;
  const elapsed = period.start <= last ? daysBetween(period.start, last) : [];

  const scores = useMemo(
    () => new Map(elapsed.map((d) => [d, dayScore(all, index, d)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, index, period.start, last],
  );
  const known = Array.from(scores.values()).filter((s): s is number => s !== null);

  const bars: BarDatum[] = useMemo(() => {
    if (type === 'week' || type === 'month') {
      return daysBetween(period.start, period.end).map((d) => ({
        key: d,
        label: type === 'week' ? formatDate(d, locale, 'weekday') : String(Number(d.slice(8))),
        title: formatDate(d, locale, 'short'),
        value: scores.get(d) ?? null,
      }));
    }
    // Quarter and year: one bar per month, the average of its days.
    const out: BarDatum[] = [];
    for (let m = period.start; m <= period.end; m = addMonths(m, 1)) {
      const prefix = m.slice(0, 7);
      const values = elapsed.filter((d) => d.startsWith(prefix)).map((d) => scores.get(d)).filter((s): s is number => s !== null && s !== undefined);
      out.push({ key: prefix, label: formatDate(m, locale, 'monthShort'), title: formatDate(m, locale, 'month'), value: avg(values) });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, period.start, period.end, scores, locale]);

  const rows = all
    .map((h) => ({ habit: h, ...rateIn(h, index, period.start, period.end, today), streak: streakOf(h, index, today) }))
    .filter((r) => r.days > 0);

  const failed = habits.status === 'error' ? habits.error : logs.status === 'error' ? logs.error : null;
  const loading = habits.status !== 'ready' || logs.status !== 'ready';

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_habits')} />
      <HabitsNav />
      <PeriodNavigator type={type} anchor={anchor} types={TYPES} onChange={(nt, a) => { setType(nt); setAnchor(a); }} />

      {failed ? (
        <ErrorState description={failed.message} onRetry={() => { void habitsStore.reload(); void habitLogsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : all.length === 0 ? (
        <EmptyState icon="barChart" title={t('hab_empty')} description={t('hab_stats_empty_hint')} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatCard label={t('hab_stat_avg')} value={avg(known) === null ? '–' : `${avg(known)}%`} />
            <StatCard label={t('hab_stat_full_days')} value={String(known.filter((s) => s === 100).length)} tone="success" />
            <StatCard label={t('hab_stat_partial_days')} value={String(known.filter((s) => s > 0 && s < 100).length)} />
          </div>

          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-fg">
              {type === 'week' || type === 'month' ? t('hab_chart_daily') : t('hab_chart_monthly')}
            </h2>
            {known.length === 0 ? (
              <p className="text-sm text-fg-muted">{t('hab_chart_empty')}</p>
            ) : (
              <BarChart data={bars} max={100} format={(v) => `${v}%`} highlight={type === 'week' || type === 'month' ? today : today.slice(0, 7)} label={`${t('hab_chart_daily')} · ${period.label}`} />
            )}
          </Card>

          <section className="space-y-2">
            <h2 className="px-1 text-base font-semibold text-fg">{t('hab_per_habit')}</h2>
            {rows.length === 0 ? (
              <EmptyState icon="repeat" title={t('hab_none_in_period')} />
            ) : (
              <List label={t('hab_per_habit')}>
                {rows.map(({ habit, done, days, streak }) => {
                  const rate = Math.round((done / days) * 100);
                  return (
                    <ListItem
                      key={habit.id}
                      title={habit.name}
                      meta={[
                        <span key="c">{t('hab_rate_meta', { done, days })}</span>,
                        streak.count > 0 ? (
                          <span key="s">{t(streak.unit === 'day' ? 'hab_streak_days' : 'hab_streak_weeks', { count: streak.count })}</span>
                        ) : null,
                        habit.archived_at ? <Badge key="a">{t('hab_archived_badge')}</Badge> : null,
                      ].filter(Boolean)}
                      trailing={<Badge tone={rate >= 80 ? 'success' : rate >= 50 ? 'primary' : 'warning'}>{`${rate}%`}</Badge>}
                    />
                  );
                })}
              </List>
            )}
          </section>
        </>
      )}
    </div>
  );
}
