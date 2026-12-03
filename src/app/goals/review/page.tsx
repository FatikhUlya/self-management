'use client';

// Goals moved from the old OKR and growth-goal pages: choose once what each
// one is now (the chosen year's priority, library, done, stopped).
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { GoalsNav } from '@/components/goals/GoalsNav';
import { useSetPriority } from '@/components/goals/useSetPriority';
import { GoalYearSwitch } from '@/components/goals/GoalYearSwitch';
import { useGoalYear } from '@/components/goals/useGoalYear';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import {
  lifeGoalsStore, categoryOf, prioritiesOf, statusOf,
  GOAL_CATEGORIES, GOAL_CATEGORY_LABEL, GOAL_STATUS_LABEL, type GoalCategory, type LifeGoal,
} from '@/lib/data/tables/lifeGoals';
import type { Json } from '@/lib/supabase/types';

function origin(g: LifeGoal): string | null {
  const l = g.legacy;
  if (!l || typeof l !== 'object' || Array.isArray(l)) return null;
  const from = (l as Record<string, Json>).from;
  return typeof from === 'string' ? from : null;
}

export default function GoalReviewPage() {
  const t = useT();
  const toast = useToast();
  const goalYear = useGoalYear();
  const { year } = goalYear;
  const goals = useTable(lifeGoalsStore);
  const pending = goals.items.filter((g) => g.needs_review);
  const priorities = prioritiesOf(goals.items, year);
  const priority = useSetPriority();

  const run = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };
  const update = (g: LifeGoal, patch: Partial<LifeGoal>) => run(() => lifeGoalsStore.update(g.id, patch));

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_goals')} />
      <GoalsNav />
      <GoalYearSwitch {...goalYear} />
      {goals.status === 'error' ? (
        <ErrorState description={goals.error?.message} onRetry={() => void lifeGoalsStore.reload()} />
      ) : goals.status !== 'ready' ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : pending.length === 0 ? (
        <EmptyState icon="checkCircle" title={t('goal_review_empty')} description={t('goal_review_empty_hint')} action={{ label: t('goal_tab_year'), href: '/goals' }} />
      ) : (
        <>
          <p className="text-sm text-fg-muted">{t('goal_review_intro', { year })}</p>
          <ul className="space-y-3">
            {pending.map((g) => {
              const cat = categoryOf(g);
              const taken = priorities.get(cat);
              const src = origin(g);
              return (
                <li key={g.id}>
                  <Card className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link href={`/goals/${g.id}`} className="break-words text-base font-medium text-fg hover:underline">{g.title}</Link>
                        <p className="text-sm text-fg-muted">
                          {t(GOAL_STATUS_LABEL[statusOf(g)])}
                          {src ? ` · ${t(src === 'growth_goals' ? 'goal_from_growth' : 'goal_from_okr')}` : ''}
                        </p>
                      </div>
                      {g.metric_target != null && <Badge>{`${g.metric_current ?? 0}/${g.metric_target} ${g.metric_unit ?? ''}`}</Badge>}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-end">
                      <label className="space-y-1 text-sm text-fg">
                        <span className="block font-medium">{t('goal_category')}</span>
                        <Select
                          value={cat}
                          onChange={(e) => void update(g, { category: e.target.value as GoalCategory })}
                          options={GOAL_CATEGORIES.map((c) => ({ value: c, label: t(GOAL_CATEGORY_LABEL[c]) }))}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="primary" icon="star" onClick={() => void priority.toggle(g, year, true)}>
                          {taken && taken.id !== g.id ? t('goal_review_replace', { year }) : t('goal_review_priority', { year })}
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => void update(g, { needs_review: false, priority_year: null })}>{t('goal_review_library')}</Button>
                        <Button size="sm" variant="ghost" onClick={() => void update(g, { needs_review: false, status: 'achieved', priority_year: null })}>{t('goal_review_achieved')}</Button>
                        <Button size="sm" variant="ghost" onClick={() => void update(g, { needs_review: false, status: 'dropped', priority_year: null })}>{t('goal_review_drop')}</Button>
                      </div>
                    </div>
                    {taken && taken.id !== g.id && <p className="text-caption text-fg-muted">{t('goal_review_taken', { title: taken.title })}</p>}
                  </Card>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {priority.dialog}
    </div>
  );
}
