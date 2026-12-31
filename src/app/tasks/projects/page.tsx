'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { TasksNav } from '@/components/tasks/TasksNav';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { ProjectNextStep } from '@/components/tasks/ProjectNextStep';
import { ProjectSheet } from '@/components/tasks/ProjectSheet';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { tasksStore, isOpen } from '@/lib/data/tables/tasks';
import {
  projectsStore, PROJECT_AREA_LABEL, PROJECT_STATUSES, PROJECT_STATUS_LABEL, type ProjectStatus,
} from '@/lib/data/tables/projects';
import { lifeGoalsStore } from '@/lib/data/tables/lifeGoals';

export default function ProjectsPage() {
  const { t } = useI18n();
  const today = todayISO();
  const { items, status, error } = useTable(projectsStore);
  const tasksState = useTable(tasksStore);
  const tasks = tasksState.items;
  const goals = useTable(lifeGoalsStore).items;
  const [filter, setFilter] = usePersistentState<ProjectStatus>('tasks:projects:status', 'active', PROJECT_STATUSES);
  const [adding, setAdding] = useState(false);
  const [taskFor, setTaskFor] = useState<string | null>(null);

  const stats = useMemo(() => {
    const map = new Map<string, { open: number; done: number; overdue: number }>();
    for (const task of tasks) {
      if (!task.project_id || task.status === 'cancelled') continue;
      const s = map.get(task.project_id) ?? { open: 0, done: 0, overdue: 0 };
      if (isOpen(task)) {
        s.open += 1;
        if (task.due && task.due < today) s.overdue += 1;
      } else s.done += 1;
      map.set(task.project_id, s);
    }
    return map;
  }, [tasks, today]);
  const goalTitle = useMemo(() => new Map(goals.map((g) => [g.id, g.title])), [goals]);

  const counts = useMemo(
    () => Object.fromEntries(PROJECT_STATUSES.map((s) => [s, items.filter((p) => (p.status ?? 'active') === s).length])) as Record<ProjectStatus, number>,
    [items],
  );
  const shown = items
    .filter((p) => (p.status ?? 'active') === filter)
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_tasks')}
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            {t('proj_add')}
          </Button>
        }
      />
      <TasksNav />
      <SegmentedControl
        label={t('proj_status')}
        value={filter}
        onChange={setFilter}
        options={PROJECT_STATUSES.map((s) => ({ value: s, label: t(PROJECT_STATUS_LABEL[s]), count: counts[s] || undefined }))}
      />

      {status === 'error' ? (
        <ErrorState description={error?.message} onRetry={() => void projectsStore.reload()} />
      ) : status !== 'ready' ? (
        <div className="grid gap-4 md:grid-cols-2" role="status" aria-busy="true" aria-label={t('ui_loading')}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-lg" />)}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon="folder"
          title={filter === 'active' ? t('proj_empty') : t('proj_empty_status', { status: t(PROJECT_STATUS_LABEL[filter]).toLowerCase() })}
          description={filter === 'active' ? t('proj_empty_hint') : undefined}
          action={filter === 'active' ? { label: t('proj_add'), onClick: () => setAdding(true), icon: 'plus' } : undefined}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {shown.map((p) => {
            const s = stats.get(p.id) ?? { open: 0, done: 0, overdue: 0 };
            const total = s.open + s.done;
            const area = p.area && p.area in PROJECT_AREA_LABEL ? t(PROJECT_AREA_LABEL[p.area as keyof typeof PROJECT_AREA_LABEL]) : p.area;
            return (
              <li key={p.id}>
                {/* The title link covers the card; the buttons sit above it. */}
                <Card className="relative h-full transition-shadow duration-base hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="min-w-0 text-title-sm text-fg break-words">
                      <Link href={`/tasks/projects/${p.id}`} className="rounded-sm after:absolute after:inset-0 after:rounded-xl">{p.name}</Link>
                    </h2>
                    {s.overdue > 0 && <Badge tone="danger">{t('proj_overdue', { count: s.overdue })}</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-fg-muted">
                    {[area, p.life_goal_id ? goalTitle.get(p.life_goal_id) : null].filter(Boolean).join(' · ') || t('proj_no_area')}
                  </p>
                  <ProgressBar
                    className="mt-4"
                    value={s.done}
                    max={Math.max(total, 1)}
                    label={t('proj_progress')}
                    detail={total ? t('proj_tasks_done', { done: s.done, total }) : t('proj_no_tasks')}
                    tone={total && s.done === total ? 'success' : 'primary'}
                  />
                  {tasksState.status === 'ready' && (
                    <ProjectNextStep project={p} total={total} done={s.done} onAddTask={() => setTaskFor(p.id)} className="relative z-10 mt-3 w-fit" />
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <ProjectSheet open={adding} onClose={() => setAdding(false)} />
      <TaskSheet open={taskFor !== null} defaults={taskFor ? { project_id: taskFor } : undefined} onClose={() => setTaskFor(null)} />
    </div>
  );
}
