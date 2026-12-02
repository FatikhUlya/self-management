'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Input } from '@/components/ui/Input';
import { List, ListItem } from '@/components/ui/ListItem';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { TasksNav } from '@/components/tasks/TasksNav';
import { NoteSheet } from '@/components/tasks/NoteSheet';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatTimestamp } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { notesStore, convertedTo, type Note } from '@/lib/data/tables/inbox';
import { projectsStore } from '@/lib/data/tables/projects';

const VIEWS = ['active', 'archived'] as const;
type View = (typeof VIEWS)[number];

export default function InboxPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const { items, status, error } = useTable(notesStore);
  const actions = useTableActions(notesStore);
  const projectActions = useTableActions(projectsStore);
  const [view, setView] = usePersistentState<View>('tasks:inbox:view', 'active', VIEWS);
  const [quick, setQuick] = useState('');
  const [sheet, setSheet] = useState<{ open: boolean; note: Note | null }>({ open: false, note: null });
  const [toTask, setToTask] = useState<Note | null>(null);

  const active = items.filter((n) => n.status !== 'archived');
  const archived = items.filter((n) => n.status === 'archived');
  const shown = (view === 'active' ? active : archived).slice().sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));

  const addQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title) return;
    setQuick('');
    if (!(await actions.add({ title, status: 'active' }))) setQuick(title);
  };

  const archive = (n: Note, to: 'archived' | 'active') => {
    void actions.update(n.id, { status: to }).then((ok) => ok && toast.success(to === 'archived' ? t('inbox_archived') : t('inbox_restored')));
  };

  const makeProject = async (n: Note) => {
    const project = await projectActions.add({ name: n.title, status: 'active', description: n.notes, area: n.area });
    if (!project) return;
    await actions.update(n.id, { status: 'archived', converted_to: { table: 'projects', id: project.id } });
    toast.success(t('inbox_made_project'));
    router.push(`/tasks/projects/${project.id}`);
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_tasks')}
        actions={
          <Button variant="primary" icon="plus" onClick={() => setSheet({ open: true, note: null })}>
            {t('inbox_add')}
          </Button>
        }
      />
      <TasksNav />
      <p className="text-sm text-fg-muted">{t('inbox_intro')}</p>
      <SegmentedControl
        label={t('task_view')}
        value={view}
        onChange={setView}
        options={[
          { value: 'active', label: t('inbox_view_active'), count: active.length || undefined },
          { value: 'archived', label: t('inbox_view_archived') },
        ]}
      />
      {view === 'active' && (
        <form onSubmit={addQuick} className="relative">
          <Input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder={t('inbox_quick_placeholder')} aria-label={t('inbox_add')} enterKeyHint="done" className="pr-20" />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-caption text-fg-muted" aria-hidden="true">Enter</span>
        </form>
      )}

      {status === 'error' ? (
        <ErrorState description={error?.message} onRetry={() => void notesStore.reload()} />
      ) : status !== 'ready' ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon="inbox"
          title={view === 'active' ? t('inbox_empty') : t('inbox_empty_archived')}
          description={view === 'active' ? t('inbox_empty_hint') : undefined}
        />
      ) : (
        <List label={t('task_tab_inbox')}>
          {shown.map((n) => {
            const conv = convertedTo(n);
            return (
              <ListItem
                key={n.id}
                title={n.title}
                meta={[
                  n.created_at ? <span key="c">{formatTimestamp(n.created_at, locale)}</span> : null,
                  n.notes ? <span key="n" className="line-clamp-1">{n.notes}</span> : null,
                  conv ? <Badge key="v" tone="success">{conv.table === 'tasks' ? t('inbox_became_task') : t('inbox_became_project')}</Badge> : null,
                ].filter(Boolean)}
                onClick={() => setSheet({ open: true, note: n })}
                trailing={
                  view === 'active' ? (
                    <Button size="sm" variant="secondary" onClick={() => setToTask(n)}>
                      {t('inbox_to_task')}
                    </Button>
                  ) : undefined
                }
                actions={[
                  { label: t('ui_edit'), icon: 'edit', onSelect: () => setSheet({ open: true, note: n }) },
                  ...(view === 'active'
                    ? [
                        { label: t('inbox_to_task'), icon: 'checkSquare', onSelect: () => setToTask(n) },
                        { label: t('inbox_to_project'), icon: 'folder', onSelect: () => void makeProject(n) },
                        { label: t('inbox_archive'), icon: 'package', onSelect: () => archive(n, 'archived') },
                      ]
                    : [{ label: t('inbox_restore'), icon: 'undo', onSelect: () => archive(n, 'active') }]),
                  ...(conv ? [{ label: conv.table === 'tasks' ? t('inbox_open_task') : t('inbox_open_project'), icon: 'externalLink', onSelect: () => router.push(conv.table === 'tasks' ? '/tasks' : `/tasks/projects/${conv.id}`) }] : []),
                  { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(n.id, t('inbox_deleted')) },
                ]}
              />
            );
          })}
        </List>
      )}

      <NoteSheet open={sheet.open} note={sheet.note} onClose={() => setSheet((s) => ({ ...s, open: false }))} />
      <TaskSheet
        open={Boolean(toTask)}
        defaults={{ title: toTask?.title, description: toTask?.notes }}
        onClose={() => setToTask(null)}
        onSaved={(task) => {
          if (toTask) void actions.update(toTask.id, { status: 'archived', converted_to: { table: 'tasks', id: task.id } });
          toast.success(t('inbox_made_task'));
        }}
      />
    </div>
  );
}
