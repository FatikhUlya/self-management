'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TaskRow } from '@/components/tasks/TaskRow';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { QuickTaskInput } from '@/components/tasks/QuickTaskInput';
import { ProjectNextStep } from '@/components/tasks/ProjectNextStep';
import { ProjectSheet } from '@/components/tasks/ProjectSheet';
import { MilestoneSheet } from '@/components/tasks/MilestoneSheet';
import { useDeleteProject } from '@/components/tasks/useDeleteProject';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { tasksStore, compareTasks, isOpen, type Task } from '@/lib/data/tables/tasks';
import {
  projectsStore, milestonesStore, milestoneData, type Milestone, type MilestoneStatus,
  MILESTONE_STATUS_LABEL, PROJECT_AREA_LABEL, PROJECT_STATUS_LABEL, type ProjectStatus,
} from '@/lib/data/tables/projects';
import { lifeGoalsStore } from '@/lib/data/tables/lifeGoals';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const today = todayISO();
  const projects = useTable(projectsStore);
  const tasksState = useTable(tasksStore);
  const milestones = useTable(milestonesStore).items;
  const goals = useTable(lifeGoalsStore).items;
  const taskActions = useTableActions(tasksStore);
  const msActions = useTableActions(milestonesStore);
  const [taskSheet, setTaskSheet] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  const [msSheet, setMsSheet] = useState<{ open: boolean; milestone: Milestone | null }>({ open: false, milestone: null });
  const [editing, setEditing] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const { askDelete, dialog } = useDeleteProject(() => router.push('/tasks/projects'));

  const project = projects.items.find((p) => p.id === id) ?? null;
  const tasks = useMemo(() => tasksState.items.filter((x) => x.project_id === id), [tasksState.items, id]);
  const open = tasks.filter(isOpen).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || compareTasks(a, b));
  const done = tasks.filter((x) => !isOpen(x)).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
  const ownMilestones = milestones
    .filter((m) => milestoneData(m).project === id)
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  const goal = project?.life_goal_id ? goals.find((g) => g.id === project.life_goal_id) : null;
  const counted = tasks.filter((x) => x.status !== 'cancelled');
  const doneCount = counted.filter((x) => x.status === 'done').length;

  if (projects.status === 'error') {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('task_tab_projects')} back="/tasks/projects" />
        <ErrorState description={projects.error?.message} onRetry={() => void projectsStore.reload()} />
      </div>
    );
  }
  if (projects.status !== 'ready') {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('task_tab_projects')} back="/tasks/projects" />
        <SkeletonList rows={4} label={t('ui_loading')} />
      </div>
    );
  }
  if (!project) {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('task_tab_projects')} back="/tasks/projects" />
        <EmptyState icon="folder" title={t('proj_not_found')} description={t('proj_not_found_hint')} action={{ label: t('proj_back_to_list'), href: '/tasks/projects' }} />
      </div>
    );
  }

  const area = project.area && project.area in PROJECT_AREA_LABEL ? t(PROJECT_AREA_LABEL[project.area as keyof typeof PROJECT_AREA_LABEL]) : project.area;
  const statusKey = (project.status ?? 'active') as ProjectStatus;

  const stepsToTasks = async (m: Milestone) => {
    const data = milestoneData(m);
    const lines = (data.steps ?? '').split('\n').map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
    const ids: string[] = [];
    for (const title of lines) {
      const saved = await taskActions.add({ title, project_id: project.id, due: m.date, status: 'todo', priority: 'Medium' });
      if (saved) ids.push(saved.id);
    }
    if (ids.length) await msActions.update(m.id, { data: { ...data, stepsTasked: true, stepsTaskIds: ids } });
  };

  return (
    <div className="mx-auto max-w-content space-y-6 pb-24">
      <PageHeader
        title={project.name}
        back="/tasks/projects"
        actions={
          <>
            <Button icon="edit" onClick={() => setEditing(true)}>
              {t('ui_edit')}
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setTaskSheet({ open: true, task: null })}>
              {t('task_add')}
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusKey === 'done' ? 'success' : statusKey === 'paused' ? 'warning' : 'primary'}>{t(PROJECT_STATUS_LABEL[statusKey])}</Badge>
          {area && <span className="text-sm text-fg-muted">{area}</span>}
          {goal && (
            <Link href={`/goals/${goal.id}`} className="inline-flex items-center gap-1 text-sm text-primary-text hover:underline">
              {t('proj_goal_link', { title: goal.title })}
            </Link>
          )}
        </div>
        {project.description && <p className="mt-3 whitespace-pre-line text-base text-fg">{project.description}</p>}
        <ProgressBar
          className="mt-4"
          value={doneCount}
          max={Math.max(counted.length, 1)}
          label={t('proj_progress')}
          detail={counted.length ? t('proj_tasks_done', { done: doneCount, total: counted.length }) : t('proj_no_tasks')}
          tone={counted.length && doneCount === counted.length ? 'success' : 'primary'}
        />
        {tasksState.status === 'ready' && (
          <ProjectNextStep project={project} total={counted.length} done={doneCount} onAddTask={() => setTaskSheet({ open: true, task: null })} className="mt-4" />
        )}
      </Card>

      <ListSection
        title={t('ms_title')}
        meta={
          <Button size="sm" variant="ghost" icon="plus" onClick={() => setMsSheet({ open: true, milestone: null })}>
            {t('ms_add')}
          </Button>
        }
      >
        {ownMilestones.length === 0 ? (
          <EmptyState compact icon="flag" title={t('ms_empty')} description={t('ms_empty_hint')} />
        ) : (
          <List label={t('ms_title')}>
            {ownMilestones.map((m) => {
              const data = milestoneData(m);
              const st = (data.status ?? 'plan') as MilestoneStatus;
              const hasSteps = Boolean(data.steps?.trim());
              return (
                <ListItem
                  key={m.id}
                  title={m.title ?? ''}
                  done={st === 'done'}
                  meta={[
                    m.date ? <span key="d" className={st !== 'done' && m.date < today ? 'text-danger' : undefined}>{formatDate(m.date, locale, 'medium')}</span> : null,
                    data.deliverable ? <span key="o" className="truncate">{data.deliverable}</span> : null,
                  ].filter(Boolean)}
                  leading={<span className="text-fg-muted"><Icon name="flag" size={18} /></span>}
                  trailing={<Badge tone={st === 'done' ? 'success' : st === 'doing' ? 'primary' : 'neutral'}>{t(MILESTONE_STATUS_LABEL[st] ?? 'ms_status_plan')}</Badge>}
                  onClick={() => setMsSheet({ open: true, milestone: m })}
                  actions={[
                    { label: t('ui_edit'), icon: 'edit', onSelect: () => setMsSheet({ open: true, milestone: m }) },
                    ...(hasSteps && !data.stepsTasked ? [{ label: t('ms_steps_to_tasks'), icon: 'checkSquare', onSelect: () => void stepsToTasks(m) }] : []),
                    { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => msActions.remove(m.id, t('ms_deleted', { title: m.title ?? '' })) },
                  ]}
                />
              );
            })}
          </List>
        )}
      </ListSection>

      <ListSection title={t('mod_tasks')} meta={String(open.length)}>
        <div className="space-y-3">
          <QuickTaskInput actions={taskActions} defaults={{ project_id: project.id }} />
          {tasksState.status !== 'ready' ? (
            <SkeletonList rows={3} label={t('ui_loading')} />
          ) : open.length === 0 ? (
            <EmptyState compact icon="checkSquare" title={t(counted.length ? 'proj_no_open_tasks' : 'proj_no_tasks')} />
          ) : (
            <List label={t('mod_tasks')}>
              {open.map((task) => (
                <TaskRow key={task.id} task={task} actions={taskActions} onOpen={(x) => setTaskSheet({ open: true, task: x })} showDate today={today} />
              ))}
            </List>
          )}
          {done.length > 0 && (
            <div className="space-y-2">
              <Button variant="ghost" size="sm" iconRight={showDone ? 'chevronUp' : 'chevronDown'} onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
                {t('proj_done_tasks', { count: done.length })}
              </Button>
              {showDone && (
                <List label={t('task_group_done')}>
                  {done.map((task) => (
                    <TaskRow key={task.id} task={task} actions={taskActions} onOpen={(x) => setTaskSheet({ open: true, task: x })} showDate today={today} />
                  ))}
                </List>
              )}
            </div>
          )}
        </div>
      </ListSection>

      <TaskSheet
        open={taskSheet.open}
        task={taskSheet.task}
        defaults={{ project_id: project.id }}
        onClose={() => setTaskSheet((s) => ({ ...s, open: false }))}
      />
      <MilestoneSheet
        open={msSheet.open}
        milestone={msSheet.milestone}
        projectId={project.id}
        onClose={() => setMsSheet((s) => ({ ...s, open: false }))}
      />
      <ProjectSheet
        open={editing}
        project={project}
        onClose={() => setEditing(false)}
        onDelete={(p) => {
          setEditing(false);
          askDelete(p);
        }}
      />
      {dialog}
    </div>
  );
}

