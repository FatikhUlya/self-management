'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { DateNavigator } from '@/components/ui/DateNavigator';
import { StatCard } from '@/components/ui/StatCard';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { DayChecks } from '@/components/habits/DayChecks';
import { HabitsNav } from '@/components/habits/HabitsNav';
import { HabitRow } from '@/components/habits/HabitRow';
import { HabitSheet } from '@/components/habits/HabitSheet';
import { useHabitActions } from '@/components/habits/useHabitActions';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { addDays, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import {
  habitsStore, habitLogsStore, compareHabits, dayProgress, dayScore, indexLogs, isArchived, streakOf,
  type Habit,
} from '@/lib/data/tables/habits';
import { areaKey, areaLabel } from '@/lib/areas';

export default function HabitsTodayPage() {
  const { t } = useI18n();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const habits = useTable(habitsStore);
  const logs = useTable(habitLogsStore);
  const { toggle, setArchived, askDelete, deleteDialog } = useHabitActions();
  const [area, setArea] = usePersistentState<string>('habits:area', '');
  const [sheet, setSheet] = useState<{ open: boolean; habit: Habit | null }>({ open: false, habit: null });

  const index = useMemo(() => indexLogs(logs.items), [logs.items]);
  const active = useMemo(() => habits.items.filter((h) => !isArchived(h)).sort(compareHabits), [habits.items]);
  const archived = useMemo(() => habits.items.filter(isArchived).sort(compareHabits), [habits.items]);
  // One choice per area, also when habits store different old words for it.
  const areas = useMemo(() => Array.from(new Map(active.filter((h) => h.area).map((h) => [areaKey(h.area!), h.area!]))), [active]);
  const activeArea = area && areas.some(([key]) => key === areaKey(area)) ? areaKey(area) : '';
  const shown = activeArea ? active.filter((h) => h.area && areaKey(h.area) === activeArea) : active;

  const { done, total } = dayProgress(active, index, date);
  const week = Array.from({ length: 7 }, (_, i) => dayScore(active, index, addDays(date, -i))).filter((s): s is number => s !== null);
  const weekAvg = week.length ? Math.round(week.reduce((a, b) => a + b, 0) / week.length) : null;
  const bestStreak = active.reduce<{ name: string; count: number; unit: 'day' | 'week' } | null>((best, h) => {
    const s = streakOf(h, index, today);
    return s.count > (best?.count ?? 0) ? { name: h.name, ...s } : best;
  }, null);

  const openNew = () => setSheet({ open: true, habit: null });
  const openHabit = (habit: Habit) => setSheet({ open: true, habit });
  const loading = habits.status !== 'ready' || logs.status !== 'ready';
  const failed = habits.status === 'error' ? habits.error : logs.status === 'error' ? logs.error : null;

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_habits')}
        actions={
          <Button variant="primary" icon="plus" onClick={openNew}>
            {t('hab_add')}
          </Button>
        }
      />
      <HabitsNav />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <DateNavigator value={date} onChange={(d) => setDate(d > today ? today : d)} />
        {areas.length > 0 && (
          <Select
            aria-label={t('hab_filter_area')}
            value={activeArea}
            onChange={(e) => setArea(e.target.value)}
            className="sm:w-56"
            options={[
              { value: '', label: t('hab_all_areas') },
              ...areas.map(([key, stored]) => ({ value: key, label: areaLabel(stored, t) })),
            ]}
          />
        )}
      </div>

      {failed ? (
        <ErrorState description={failed.message} onRetry={() => { void habitsStore.reload(); void habitLogsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : (
        <>
          {active.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              <StatCard
                label={date === today ? t('hab_stat_today') : t('hab_stat_day')}
                value={`${done}/${total}`}
                tone={total > 0 && done === total ? 'success' : 'default'}
              />
              <StatCard label={t('hab_stat_7d')} value={weekAvg === null ? '–' : `${weekAvg}%`} />
              <StatCard
                label={t('hab_stat_best_streak')}
                value={bestStreak ? String(bestStreak.count) : '0'}
                unit={bestStreak?.unit === 'week' ? t('hab_unit_weeks') : t('hab_unit_days')}
                hint={bestStreak?.name}
              />
            </div>
          )}

          <Card as="section" className="space-y-5" aria-labelledby="routine-title">
            <h2 id="routine-title" className="text-base font-medium text-fg">{date === today ? t('hab_routine_today') : t('hab_routine_day')}</h2>
            {active.length === 0 ? (
              <EmptyState compact icon="repeat" title={t('hab_empty')} description={t('hab_empty_hint')} action={{ label: t('hab_add'), onClick: openNew, icon: 'plus' }} />
            ) : shown.length === 0 ? (
              <EmptyState compact icon="filter" title={t('ui_no_results')} description={t('hab_no_area_hint')} />
            ) : (
              <List label={t('mod_habits')} className="rounded-lg shadow-none">
                {shown.map((h) => (
                  <HabitRow
                    key={h.id}
                    habit={h}
                    index={index}
                    date={date}
                    today={today}
                    onToggle={(habit, d) => void toggle(habit, d)}
                    onOpen={openHabit}
                    onArchive={(habit, a) => void setArchived(habit, a)}
                    onDelete={askDelete}
                  />
                ))}
              </List>
            )}
            <DayChecks date={date} />
          </Card>
        </>
      )}

      {archived.length > 0 && (
        <details className="rounded-md border border-border">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-fg-muted">
            {t('hab_archived_section', { count: archived.length })}
          </summary>
          <List label={t('hab_archived_label')} className="border-0 border-t border-border rounded-none">
            {archived.map((h) => (
              <ListItem
                key={h.id}
                title={h.name}
                meta={t('hab_archived_meta', { count: logs.items.filter((l) => l.habit_id === h.id).length })}
                onClick={() => openHabit(h)}
                trailing={
                  <Button size="sm" variant="secondary" onClick={() => void setArchived(h, false)}>
                    {t('hab_restore')}
                  </Button>
                }
                actions={[
                  { label: t('ui_edit'), icon: 'edit', onSelect: () => openHabit(h) },
                  { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => askDelete(h) },
                ]}
              />
            ))}
          </List>
        </details>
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
