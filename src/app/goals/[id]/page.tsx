'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { NumberInput } from '@/components/ui/NumberInput';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { GoalSheet } from '@/components/goals/GoalSheet';
import { TargetList } from '@/components/goals/TargetList';
import { useDeleteGoal } from '@/components/goals/useDeleteGoal';
import { TaskRow } from '@/components/tasks/TaskRow';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { useI18n } from '@/lib/i18n/context';
import { formatDate } from '@/lib/date';
import { useGoalYear } from '@/components/goals/useGoalYear';
import { formatMoney } from '@/lib/format';
import { getPeriod } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { tasksStore, compareTasks, isOpen, type Task } from '@/lib/data/tables/tasks';
import { projectsStore } from '@/lib/data/tables/projects';
import { habitsStore, isArchived } from '@/lib/data/tables/habits';
import {
  lifeGoalsStore, goalTargetsStore, savingsStore, categoryOf, metricProgress, setPriority, statusOf, targetsOf,
  GOAL_CATEGORY_LABEL, GOAL_STATUS_LABEL, TARGET_PERIODS, TARGET_PERIOD_LABEL, type TargetPeriod,
} from '@/lib/data/tables/lifeGoals';

export default function GoalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const toast = useToast();
  const { year, today, anchor } = useGoalYear();
  const goals = useTable(lifeGoalsStore);
  const targets = useTable(goalTargetsStore).items;
  const tasks = useTable(tasksStore).items;
  const projects = useTable(projectsStore).items;
  const habits = useTable(habitsStore).items;
  const savings = useTable(savingsStore).items;
  const goalActions = useTableActions(lifeGoalsStore);
  const taskActions = useTableActions(tasksStore);
  const [editing, setEditing] = useState(false);
  const [taskSheet, setTaskSheet] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  const [period, setPeriod] = useState<TargetPeriod>('year');
  const { askDelete, dialog } = useDeleteGoal(() => router.push('/goals/library'));

  const goal = goals.items.find((g) => g.id === id) ?? null;
  const linkedTasks = useMemo(() => tasks.filter((x) => x.life_goal_id === id).sort(compareTasks), [tasks, id]);

  if (goals.status === 'error') return <ErrorState description={goals.error?.message} onRetry={() => void lifeGoalsStore.reload()} />;
  if (goals.status !== 'ready') return <SkeletonList rows={6} label={t('ui_loading')} />;
  if (!goal) {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('mod_goals')} back="/goals/library" />
        <EmptyState icon="target" title={t('goal_not_found')} description={t('goal_not_found_hint')} action={{ label: t('goal_open_library'), href: '/goals/library' }} />
      </div>
    );
  }

  const progress = metricProgress(goal);
  const isPriority = goal.priority_year === year;
  const start = period === 'none' ? today : getPeriod(period, anchor, locale).start;
  const list = period === 'none' ? targetsOf(targets, goal.id, 'none') : targetsOf(targets, goal.id, period, start);
  const allTargets = targetsOf(targets, goal.id);
  const openTasks = linkedTasks.filter(isOpen);
  const doneTasks = linkedTasks.length - openTasks.length;
  const linkedProjects = projects.filter((p) => p.life_goal_id === goal.id);
  const linkedHabits = habits.filter((h) => h.life_goal_id === goal.id && !isArchived(h));
  const linkedSavings = savings.filter((s) => s.life_goal_id === goal.id);
  const periodLabel = period === 'none' ? t('goal_tp_none') : getPeriod(period, anchor, locale).label;

  const updateCurrent = (v: number | null) => void goalActions.update(goal.id, { metric_current: v });
  const togglePriority = async () => {
    try {
      await setPriority(goals.items, goal, year, !isPriority);
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        back="/goals"
        title={goal.title}
        actions={
          <>
            {statusOf(goal) !== 'dropped' && statusOf(goal) !== 'achieved' && (
              <Button variant="secondary" icon="star" aria-pressed={isPriority} onClick={() => void togglePriority()}>
                {isPriority ? t('goal_unset_priority', { year }) : t('goal_set_priority', { year })}
              </Button>
            )}
            <Button variant="secondary" icon="edit" onClick={() => setEditing(true)}>{t('ui_edit')}</Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        <Badge>{t(GOAL_CATEGORY_LABEL[categoryOf(goal)])}</Badge>
        <Badge tone={statusOf(goal) === 'achieved' ? 'success' : statusOf(goal) === 'active' ? 'primary' : 'neutral'}>{t(GOAL_STATUS_LABEL[statusOf(goal)])}</Badge>
        {goal.priority_year && <Badge tone="warning">{t('goal_priority_of', { year: goal.priority_year })}</Badge>}
        {goal.target_date && <span>{t('goal_due', { date: formatDate(goal.target_date, locale, 'medium') })}</span>}
      </div>

      {goal.needs_review && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-fg">
          <span className="flex-1">{t('goal_review_one')}</span>
          <Button size="sm" variant="secondary" onClick={() => void goalActions.update(goal.id, { needs_review: false })}>{t('goal_review_done')}</Button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          {(goal.why || goal.success_metric || goal.notes) && (
            <Card as="section" className="space-y-3">
              {goal.why && <div><h2 className="text-sm text-fg-muted">{t('goal_why')}</h2><p className="whitespace-pre-wrap text-base text-fg">{goal.why}</p></div>}
              {goal.success_metric && <div><h2 className="text-sm text-fg-muted">{t('goal_success')}</h2><p className="whitespace-pre-wrap text-base text-fg">{goal.success_metric}</p></div>}
              {goal.notes && <div><h2 className="text-sm text-fg-muted">{t('goal_notes')}</h2><p className="whitespace-pre-wrap text-base text-fg">{goal.notes}</p></div>}
            </Card>
          )}

          {goal.metric_target != null && (
            <Card as="section" className="space-y-3" aria-labelledby="metric-title">
              <h2 id="metric-title" className="text-base font-medium text-fg">{t('goal_metric')}</h2>
              <ProgressBar value={progress ?? 0} label={t('goal_progress')} detail={`${progress ?? 0}%`} />
              <div className="flex flex-wrap items-end gap-3 text-sm text-fg-muted">
                <span>{t('goal_metric_from_to', { start: goal.metric_start ?? 0, target: goal.metric_target, unit: goal.metric_unit ?? '' })}</span>
                <label className="ml-auto flex items-center gap-2">
                  <span>{t('goal_metric_current')}</span>
                  <NumberInput value={goal.metric_current} onValueChange={updateCurrent} decimal unit={goal.metric_unit ?? undefined} className="w-32" />
                </label>
              </div>
            </Card>
          )}

          <Card as="section" className="space-y-3" aria-labelledby="targets-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="targets-title" className="text-base font-medium text-fg">{t('goal_targets')}</h2>
              <span className="text-sm tabular-nums text-fg-muted">{t('goal_targets_done', { done: allTargets.filter((x) => x.done).length, total: allTargets.length })}</span>
            </div>
            <SegmentedControl<TargetPeriod>
              label={t('goal_target_period')}
              value={period}
              onChange={setPeriod}
              options={TARGET_PERIODS.map((p) => ({ value: p, label: t(TARGET_PERIOD_LABEL[p]), count: (p === 'none' ? targetsOf(targets, goal.id, 'none') : targetsOf(targets, goal.id, p, getPeriod(p, today, locale).start)).length || undefined }))}
            />
            <p className="text-sm text-fg-muted">{periodLabel}</p>
            <TargetList
              goalId={goal.id}
              type={period}
              start={start}
              items={list}
              placeholder={t('goal_add_target_placeholder', { period: period === 'none' ? t('goal_tp_none') : getPeriod(period, today, locale).short })}
              addLabel={t('goal_add_target')}
            />
          </Card>

          <section className="space-y-2" aria-labelledby="tasks-title">
            <div className="flex items-center justify-between px-1">
              <h2 id="tasks-title" className="text-base font-medium text-fg">{t('goal_linked_tasks')}</h2>
              <Button size="sm" variant="ghost" icon="plus" onClick={() => setTaskSheet({ open: true, task: null })}>{t('task_add')}</Button>
            </div>
            {openTasks.length === 0 ? (
              <p className="px-1 text-sm text-fg-muted">{doneTasks ? t('goal_tasks_all_done', { count: doneTasks }) : t('goal_tasks_none')}</p>
            ) : (
              <List label={t('goal_linked_tasks')}>
                {openTasks.map((task) => (
                  <TaskRow key={task.id} task={task} actions={taskActions} onOpen={(x) => setTaskSheet({ open: true, task: x })} showDate today={today} />
                ))}
              </List>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-5">
          <Card as="section" className="space-y-2" aria-labelledby="links-title">
            <h2 id="links-title" className="text-base font-medium text-fg">{t('goal_links')}</h2>
            <LinkGroup title={t('goal_linked_projects')} empty={t('goal_links_none')} items={linkedProjects.map((p) => ({ id: p.id, label: p.name, href: `/tasks/projects/${p.id}` }))} />
            <LinkGroup title={t('goal_linked_habits')} empty={t('goal_links_none')} items={linkedHabits.map((h) => ({ id: h.id, label: h.name, href: '/habits' }))} />
            <LinkGroup
              title={t('goal_linked_savings')}
              empty={t('goal_links_none')}
              items={linkedSavings.map((s) => ({ id: s.id, label: `${s.title} · ${formatMoney(s.current_amount, locale)} / ${formatMoney(s.target_amount, locale)}`, href: '/finance/savings' }))}
            />
            <p className="pt-1 text-caption text-fg-muted">{t('goal_links_hint')}</p>
          </Card>
          <Button variant="ghost" icon="trash" className="text-danger" onClick={() => askDelete(goal)}>{t('goal_delete')}</Button>
        </aside>
      </div>

      <GoalSheet open={editing} goal={goal} onClose={() => setEditing(false)} onDelete={askDelete} />
      <TaskSheet open={taskSheet.open} task={taskSheet.task} defaults={{ life_goal_id: goal.id }} onClose={() => setTaskSheet((s) => ({ ...s, open: false }))} />
      {dialog}
    </div>
  );
}

function LinkGroup({ title, empty, items }: { title: string; empty: string; items: { id: string; label: string; href: string }[] }) {
  return (
    <div>
      <h3 className="text-sm text-fg-muted">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-fg-muted">{empty}</p>
      ) : (
        <ul className="space-y-1">
          {items.map((x) => (
            <li key={x.id}>
              <Link href={x.href} className="text-sm text-primary-text hover:underline">{x.label}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
