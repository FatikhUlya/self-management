'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { List, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TasksNav } from '@/components/tasks/TasksNav';
import { TaskRow } from '@/components/tasks/TaskRow';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { QuickTaskInput } from '@/components/tasks/QuickTaskInput';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { tasksStore, compareTasks, taskGroup, isOpen, type Task } from '@/lib/data/tables/tasks';
import { projectsStore } from '@/lib/data/tables/projects';
import type { TranslationKey } from '@/lib/i18n/id';

const VIEWS = ['today', 'upcoming', 'all', 'done'] as const;
type View = (typeof VIEWS)[number];

interface Group {
  key: string;
  title: string;
  items: Task[];
  showDate: boolean;
}

export default function TasksPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const { items, status, error } = useTable(tasksStore);
  const projects = useTable(projectsStore).items;
  const actions = useTableActions(tasksStore);
  const [view, setView] = usePersistentState<View>('tasks:view', 'today', VIEWS);
  const [projectFilter, setProjectFilter] = usePersistentState<string>('tasks:project', '');
  const [query, setQuery] = useState('');
  const [sheet, setSheet] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });

  const projectName = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const projectExists = !projectFilter || projectFilter === 'none' || projectName.has(projectFilter);
  const activeProject = projectExists ? projectFilter : '';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((task) => {
      if (activeProject === 'none' && task.project_id) return false;
      if (activeProject && activeProject !== 'none' && task.project_id !== activeProject) return false;
      if (q && !`${task.title} ${task.description ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, activeProject, query]);

  const groups = useMemo<Group[]>(() => {
    const open = filtered.filter(isOpen);
    const by = (key: ReturnType<typeof taskGroup>) => open.filter((x) => taskGroup(x, today) === key).sort(compareTasks);
    const label = (k: TranslationKey) => t(k);
    if (view === 'done') {
      const done = filtered
        .filter((x) => !isOpen(x))
        .sort((a, b) => (b.completed_at ?? b.updated_at ?? '').localeCompare(a.completed_at ?? a.updated_at ?? ''));
      return [{ key: 'done', title: label('task_group_done'), items: done, showDate: true }];
    }
    const overdue = { key: 'overdue', title: label('task_group_overdue'), items: by('overdue'), showDate: true };
    const todayGroup = { key: 'today', title: label('task_group_today'), items: by('today'), showDate: false };
    const upcomingByDay = () => {
      const days = new Map<string, Task[]>();
      for (const task of by('upcoming').sort((a, b) => a.due!.localeCompare(b.due!) || compareTasks(a, b))) {
        days.set(task.due!, [...(days.get(task.due!) ?? []), task]);
      }
      return Array.from(days, ([day, list]) => ({ key: day, title: formatDate(day, locale, 'short'), items: list, showDate: false }));
    };
    if (view === 'today') {
      const doing = open.filter((x) => x.status === 'doing' && taskGroup(x, today) !== 'overdue' && taskGroup(x, today) !== 'today').sort(compareTasks);
      return [overdue, todayGroup, { key: 'doing', title: label('task_group_doing'), items: doing, showDate: true }];
    }
    if (view === 'upcoming') return upcomingByDay();
    return [
      overdue,
      todayGroup,
      { key: 'upcoming', title: label('task_group_upcoming'), items: by('upcoming').sort((a, b) => a.due!.localeCompare(b.due!) || compareTasks(a, b)), showDate: true },
      { key: 'someday', title: label('task_group_someday'), items: by('someday'), showDate: false },
    ];
  }, [filtered, view, today, t, locale]);

  const visible = groups.filter((g) => g.items.length > 0);
  const counts = useMemo(() => {
    const open = items.filter(isOpen);
    return {
      today: open.filter((x) => ['overdue', 'today'].includes(taskGroup(x, today))).length,
      upcoming: open.filter((x) => taskGroup(x, today) === 'upcoming').length,
    };
  }, [items, today]);

  const defaults = {
    due: view === 'today' ? today : undefined,
    project_id: activeProject && activeProject !== 'none' ? activeProject : undefined,
  };
  const openNew = () => setSheet({ open: true, task: null });
  const openTask = (task: Task) => setSheet({ open: true, task });

  const empty = (() => {
    if (query) return { title: t('ui_no_results'), description: t('ui_no_results_hint') };
    switch (view) {
      case 'today': return { title: t('task_empty_today'), description: t('task_empty_today_hint') };
      case 'upcoming': return { title: t('task_empty_upcoming'), description: t('task_empty_upcoming_hint') };
      case 'done': return { title: t('task_empty_done'), description: t('task_empty_done_hint') };
      default: return { title: t('task_empty_all'), description: t('task_empty_all_hint') };
    }
  })();

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_tasks')}
        actions={
          <Button variant="primary" icon="plus" onClick={openNew}>
            {t('task_add')}
          </Button>
        }
      />
      <TasksNav />

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <SegmentedControl
          fullWidth
          className="lg:w-auto"
          label={t('task_view')}
          value={view}
          onChange={setView}
          options={[
            { value: 'today', label: t('task_view_today'), count: counts.today || undefined },
            { value: 'upcoming', label: t('task_view_upcoming'), count: counts.upcoming || undefined },
            { value: 'all', label: t('task_view_all') },
            { value: 'done', label: t('task_view_done') },
          ]}
        />
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 lg:flex lg:justify-end">
          <Select
            aria-label={t('task_filter_project')}
            value={activeProject}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="min-w-0 lg:w-48"
            options={[
              { value: '', label: t('task_all_projects') },
              { value: 'none', label: t('task_no_project') },
              ...projects.filter((p) => p.status !== 'done' || p.id === activeProject).map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('ui_search')}
            aria-label={t('task_search')}
            className="min-w-0 lg:w-56"
          />
        </div>
      </div>

      {view !== 'done' && <QuickTaskInput actions={actions} defaults={defaults} />}

      {status === 'error' ? (
        <ErrorState description={error?.message} onRetry={() => void tasksStore.reload()} />
      ) : status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="checkSquare"
          title={empty.title}
          description={empty.description}
          action={view === 'done' || query ? undefined : { label: t('task_add'), onClick: openNew, icon: 'plus' }}
        />
      ) : (
        <div className="space-y-5">
          {visible.map((g) => (
            <ListSection key={g.key} title={g.title} meta={String(g.items.length)}>
              <List label={g.title}>
                {g.items.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    actions={actions}
                    onOpen={openTask}
                    projectName={task.project_id ? projectName.get(task.project_id) : null}
                    showDate={g.showDate}
                    today={today}
                  />
                ))}
              </List>
            </ListSection>
          ))}
        </div>
      )}

      <TaskSheet open={sheet.open} task={sheet.task} defaults={defaults} onClose={() => setSheet((s) => ({ ...s, open: false }))} />
    </div>
  );
}
