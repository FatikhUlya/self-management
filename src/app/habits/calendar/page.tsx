'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { List } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { HabitsNav } from '@/components/habits/HabitsNav';
import { HabitRow } from '@/components/habits/HabitRow';
import { HabitSheet } from '@/components/habits/HabitSheet';
import { useHabitActions } from '@/components/habits/useHabitActions';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, monthGrid, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { habitsStore, habitLogsStore, activeOn, compareHabits, dayScore, indexLogs, isArchived, type Habit } from '@/lib/data/tables/habits';

/** Fill for a day's score: full, at least half, some, none. */
function scoreTone(score: number | null): string {
  if (score === null || score === 0) return '';
  if (score === 100) return 'bg-success text-success-foreground';
  if (score >= 50) return 'bg-success-soft text-success';
  return 'bg-warning-soft text-warning';
}

export default function HabitsCalendarPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const habits = useTable(habitsStore);
  const logs = useTable(habitLogsStore);
  const { toggle, setArchived, askDelete, deleteDialog } = useHabitActions();
  const [sheet, setSheet] = useState<{ open: boolean; habit: Habit | null }>({ open: false, habit: null });

  const index = useMemo(() => indexLogs(logs.items), [logs.items]);
  const all = useMemo(() => [...habits.items].sort(compareHabits), [habits.items]);
  const grid = monthGrid(anchor);
  const month = anchor.slice(0, 7);
  const dayList = all.filter((h) => (isArchived(h) ? activeOn(h, index, selected) : true));

  const failed = habits.status === 'error' ? habits.error : logs.status === 'error' ? logs.error : null;
  const loading = habits.status !== 'ready' || logs.status !== 'ready';

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_habits')}
        actions={
          <Button variant="primary" icon="plus" onClick={() => setSheet({ open: true, habit: null })}>
            {t('hab_add')}
          </Button>
        }
      />
      <HabitsNav />
      <PeriodNavigator type="month" types={['month']} anchor={anchor} onChange={(_, a) => setAnchor(a)} />

      {failed ? (
        <ErrorState description={failed.message} onRetry={() => { void habitsStore.reload(); void habitLogsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : all.length === 0 ? (
        <EmptyState icon="repeat" title={t('hab_empty')} description={t('hab_empty_hint')} action={{ label: t('hab_add'), onClick: () => setSheet({ open: true, habit: null }), icon: 'plus' }} />
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-border bg-surface">
            <div className="grid grid-cols-7 border-b border-border bg-surface-2 text-center text-caption text-fg-muted">
              {grid.slice(0, 7).map((d) => (
                <div key={d} className="py-2">{formatDate(d, locale, 'weekday')}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {grid.map((day) => {
                const inMonth = day.slice(0, 7) === month;
                const future = day > today;
                const score = future ? null : dayScore(all, index, day);
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={future}
                    aria-pressed={day === selected}
                    onClick={() => setSelected(day)}
                    aria-label={`${formatDate(day, locale, 'long')}: ${score === null ? t('ui_no_data') : `${score}%`}`}
                    className={cn(
                      'flex min-h-14 flex-col items-center justify-center gap-1 border-b border-r border-border p-1 md:min-h-20 [&:nth-child(7n)]:border-r-0',
                      !inMonth && 'bg-surface-2/50 text-fg-muted',
                      day === selected && 'ring-2 ring-inset ring-primary',
                      !future && 'hover:bg-primary-soft/50',
                      future && 'cursor-default opacity-60',
                    )}
                  >
                    <span className={cn('flex h-8 w-8 items-center justify-center rounded-full text-sm tabular-nums', scoreTone(score), day === today && score === null && 'font-semibold text-primary-text')}>
                      {Number(day.slice(8))}
                    </span>
                    <span className="hidden text-caption tabular-nums text-fg-muted md:block">{score === null ? '' : `${score}%`}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-muted" aria-label={t('hab_legend')}>
            <li className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-success" />{t('hab_legend_full')}</li>
            <li className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-success-soft border border-success" />{t('hab_legend_half')}</li>
            <li className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-warning-soft border border-warning" />{t('hab_legend_some')}</li>
          </ul>

          <section className="space-y-2">
            <h2 className="px-1 text-base font-semibold text-fg">{formatDate(selected, locale, 'long')}</h2>
            {dayList.length === 0 ? (
              <EmptyState icon="repeat" title={t('hab_none_that_day')} />
            ) : (
              <List label={formatDate(selected, locale, 'long')}>
                {dayList.map((h) => (
                  <HabitRow
                    key={h.id}
                    habit={h}
                    index={index}
                    date={selected}
                    today={today}
                    onToggle={(habit, d) => void toggle(habit, d)}
                    onOpen={(habit) => setSheet({ open: true, habit })}
                    onArchive={(habit, a) => void setArchived(habit, a)}
                    onDelete={askDelete}
                  />
                ))}
              </List>
            )}
          </section>
        </>
      )}

      <HabitSheet
        open={sheet.open}
        habit={sheet.habit}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
        onArchive={(habit, a) => void setArchived(habit, a)}
        onDelete={askDelete}
      />
      {deleteDialog}
    </div>
  );
}
