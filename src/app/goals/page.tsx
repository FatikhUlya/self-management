'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { StatCard } from '@/components/ui/StatCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { GoalsNav } from '@/components/goals/GoalsNav';
import { TargetList } from '@/components/goals/TargetList';
import { PriorityPicker } from '@/components/goals/PriorityPicker';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { todayISO } from '@/lib/date';
import { getPeriod, periodProgress, type PeriodType } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import {
  lifeGoalsStore, goalTargetsStore, prioritiesOf, targetsOf, metricProgress,
  GOAL_CATEGORIES, GOAL_CATEGORY_ICON, GOAL_CATEGORY_LABEL, CASCADE_PERIODS, PARENT_PERIOD,
  type CascadePeriod, type GoalCategory,
} from '@/lib/data/tables/lifeGoals';

export default function GoalsYearPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const goals = useTable(lifeGoalsStore);
  const targets = useTable(goalTargetsStore);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [type, setType] = usePersistentState<CascadePeriod>('goals:period', 'week', CASCADE_PERIODS);
  const [anchor, setAnchor] = useState(today);
  const [picking, setPicking] = useState<GoalCategory | null>(null);

  const priorities = useMemo(() => prioritiesOf(goals.items, year), [goals.items, year]);
  const yearRange = getPeriod('year', `${year}-01-01`, locale);
  const yp = periodProgress(yearRange, today);
  const period = getPeriod(type, anchor, locale);
  const parentType = PARENT_PERIOD[type];
  const parent = getPeriod(parentType, anchor, locale);
  const inYear = period.start.slice(0, 4) === String(year) || period.end.slice(0, 4) === String(year);
  const weekStart = getPeriod('week', today, locale).start;
  const weekTargets = targets.items.filter((x) => x.period_type === 'week' && x.period_start === weekStart && Array.from(priorities.values()).some((g) => g.id === x.life_goal_id));
  const review = goals.items.filter((g) => g.needs_review).length;

  const failed = goals.status === 'error' ? goals.error : targets.status === 'error' ? targets.error : null;
  const loading = goals.status !== 'ready' || targets.status !== 'ready';

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_goals')} />
      <GoalsNav />
      <PeriodNavigator type="year" types={['year']} anchor={`${year}-06-01`} onChange={(_, a) => setYear(Number(a.slice(0, 4)))} />

      {review > 0 && (
        <Link href="/goals/review" className="flex items-center gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-fg hover:bg-warning-soft/80">
          <Icon name="alertTriangle" size={18} className="text-warning" />
          <span className="flex-1">{t('goal_review_banner', { count: review })}</span>
          <Icon name="chevronRight" size={18} />
        </Link>
      )}

      {failed ? (
        <ErrorState description={failed.message} onRetry={() => { void lifeGoalsStore.reload(); void goalTargetsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={6} label={t('ui_loading')} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatCard label={t('goal_stat_year', { year })} value={`${Math.round((yp.elapsed / yp.total) * 100)}%`} hint={t('goal_stat_year_hint')} />
            <StatCard label={t('goal_stat_priorities')} value={`${priorities.size}/8`} tone={priorities.size === 8 ? 'success' : 'default'} />
            <StatCard label={t('goal_stat_week')} value={`${weekTargets.filter((x) => x.done).length}/${weekTargets.length}`} />
          </div>

          <PeriodNavigator
            types={[...CASCADE_PERIODS] as PeriodType[]}
            type={type}
            anchor={anchor}
            onChange={(nt, a) => { setType(nt as CascadePeriod); setAnchor(a); }}
          />
          {!inYear && <p className="text-sm text-fg-muted">{t('goal_outside_year', { year })}</p>}

          <div className="grid gap-4 lg:grid-cols-2">
            {GOAL_CATEGORIES.map((c) => {
              const goal = priorities.get(c);
              const list = goal ? targetsOf(targets.items, goal.id, type, period.start) : [];
              const parentList = goal ? targetsOf(targets.items, goal.id, parentType, parent.start) : [];
              const progress = goal ? metricProgress(goal) : null;
              return (
                <Card key={c} as="section" className="space-y-3" aria-labelledby={`cat-${c}`}>
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-text">
                      <Icon name={GOAL_CATEGORY_ICON[c]} size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 id={`cat-${c}`} className="text-sm text-fg-muted">{t(GOAL_CATEGORY_LABEL[c])}</h2>
                      {goal ? (
                        <Link href={`/goals/${goal.id}`} className="block break-words text-base font-semibold text-fg hover:underline">
                          {goal.title}
                        </Link>
                      ) : (
                        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setPicking(c)}>
                          {t('goal_pick_priority')}
                        </Button>
                      )}
                    </div>
                    {list.length > 0 && <span className="text-sm tabular-nums text-fg-muted">{list.filter((x) => x.done).length}/{list.length}</span>}
                  </div>
                  {goal && progress !== null && (
                    <ProgressBar value={progress} label={t('goal_progress')} detail={`${progress}%`} />
                  )}
                  {goal && parentList.length > 0 && (
                    <div className="rounded-md bg-surface-2 px-3 py-2">
                      <p className="text-caption text-fg-muted">{t('goal_parent_targets', { period: parent.short })}</p>
                      <ul className="mt-1 space-y-0.5 text-sm">
                        {parentList.map((x) => (
                          <li key={x.id} className={x.done ? 'text-fg-muted line-through' : 'text-fg'}>{x.title}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {goal && (
                    <TargetList
                      goalId={goal.id}
                      type={type}
                      start={period.start}
                      items={list}
                      placeholder={t('goal_add_target_placeholder', { period: period.short })}
                      addLabel={t('goal_add_target_for', { area: t(GOAL_CATEGORY_LABEL[c]) })}
                    />
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}

      <PriorityPicker category={picking} year={year} onClose={() => setPicking(null)} />
    </div>
  );
}
