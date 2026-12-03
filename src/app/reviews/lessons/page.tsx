'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { ReviewsNav } from '@/components/reviews/ReviewsNav';
import { LessonSheet } from '@/components/reviews/LessonSheet';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { tasksStore } from '@/lib/data/tables/tasks';
import { projectsStore } from '@/lib/data/tables/projects';
import { lessonsStore, lessonData, actionLines, LESSON_FIELDS, type Lesson } from '@/lib/data/tables/reviews';

const searchText = (l: Lesson) => {
  const d = lessonData(l);
  return [l.title, ...LESSON_FIELDS.map((k) => d[k]), ...actionLines(d.actions)].filter(Boolean).join(' ').toLowerCase();
};

export default function LessonsPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const lessons = useTable(lessonsStore);
  const tasks = useTable(tasksStore);
  const projects = useTable(projectsStore);
  const actions = useTableActions(lessonsStore);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Lesson | null>(null);
  const [adding, setAdding] = useState(false);

  const sorted = useMemo(
    () => [...lessons.items].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (b.created_at ?? '').localeCompare(a.created_at ?? '')),
    [lessons.items],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? sorted.filter((l) => searchText(l).includes(q)) : sorted;
  }, [sorted, query]);

  /** Each action line becomes a task due today, in the lesson's project. */
  const makeTasks = async (l: Lesson) => {
    const d = lessonData(l);
    const lines = actionLines(d.actions);
    const projectId = d.project && projects.items.some((p) => p.id === d.project) ? d.project : null;
    try {
      const ids: string[] = [];
      for (const title of lines) {
        const task = await tasksStore.add({ title, due: todayISO(), priority: 'Medium', status: 'todo', project_id: projectId });
        ids.push(task.id);
      }
      await lessonsStore.update(l.id, { data: { ...d, actionsTasked: true, actionsTaskIds: ids } });
      toast.success(t('ls_tasks_made', { count: ids.length }));
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  const progress = (l: Lesson) => {
    const d = lessonData(l);
    if (!d.actionsTasked) return null;
    const ids = Array.isArray(d.actionsTaskIds) ? d.actionsTaskIds.map(String) : [];
    if (!ids.length) return <Badge key="t" tone="success">{t('ls_tasked')}</Badge>;
    const done = ids.filter((id) => tasks.items.find((x) => x.id === id)?.status === 'done').length;
    return <Badge key="t" tone={done === ids.length ? 'success' : undefined}>{t('ls_tasks_done', { done, total: ids.length })}</Badge>;
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_reviews')}
        actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>{t('ls_add')}</Button>}
      />
      <ReviewsNav />
      <p className="text-sm text-fg-muted">{t('ls_intro')}</p>

      {lessons.status === 'error' ? (
        <ErrorState description={lessons.error?.message} onRetry={() => void lessonsStore.reload()} />
      ) : lessons.status !== 'ready' ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : sorted.length === 0 ? (
        <EmptyState icon="lightbulb" title={t('ls_empty')} description={t('ls_empty_hint')} action={{ label: t('ls_add'), onClick: () => setAdding(true), icon: 'plus' }} />
      ) : (
        <>
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('ls_search')} className="md:w-80" />
          {shown.length === 0 ? (
            <EmptyState icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : (
            <List label={t('rv_tab_lessons')}>
              {shown.map((l) => {
                const d = lessonData(l);
                const lines = actionLines(d.actions);
                return (
                  <ListItem
                    key={l.id}
                    title={l.title || t('ls_untitled')}
                    meta={[
                      l.date ? <span key="d">{formatDate(l.date, locale, 'medium')}</span> : null,
                      progress(l),
                      d.lesson ? <span key="x" className="line-clamp-2 w-full">{text(d.lesson)}</span> : null,
                    ].filter(Boolean)}
                    onClick={() => setEditing(l)}
                    actions={[
                      { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(l) },
                      ...(lines.length && !d.actionsTasked
                        ? [{ label: t('ls_make_tasks', { count: lines.length }), icon: 'checkSquare', onSelect: () => void makeTasks(l) }]
                        : []),
                      { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(l.id, t('ls_deleted', { title: l.title ?? '' })) },
                    ]}
                  />
                );
              })}
            </List>
          )}
        </>
      )}

      <LessonSheet open={adding || editing !== null} lesson={editing} onClose={() => { setAdding(false); setEditing(null); }} />
    </div>
  );
}

const text = (v: unknown) => (typeof v === 'string' ? v : '');
