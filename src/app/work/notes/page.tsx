'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { CareerNav } from '@/components/career/CareerNav';
import { WorkNoteSheet } from '@/components/career/WorkNoteSheet';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { projectsStore } from '@/lib/data/tables/projects';
import { linesToTasks, lines, isTasked } from '@/lib/data/tables/recordTasks';
import {
  visitsStore, casesStore, meetingsStore, NOTE_STORE, NOTE_KINDS, NOTE_KIND_LABEL, NOTE_FIELDS, obj, text, isNoteKind, type NoteKind, type LifeRecord,
} from '@/lib/data/tables/career';

type Filter = 'all' | NoteKind;
const FILTERS: Filter[] = ['all', ...NOTE_KINDS];

export default function WorkNotesPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const visits = useTable(visitsStore);
  const cases = useTable(casesStore);
  const meetings = useTable(meetingsStore);
  const projects = useTable(projectsStore);
  const visitActions = useTableActions(visitsStore);
  const caseActions = useTableActions(casesStore);
  const meetingActions = useTableActions(meetingsStore);
  const remover = { site_visit: visitActions, case_study: caseActions, meeting: meetingActions };
  const [filter, setFilter] = usePersistentState<Filter>('career:notes:kind', 'all', FILTERS);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ record?: LifeRecord; kind?: NoteKind } | null>(null);

  // Old links: /work/notes?type=meeting
  useEffect(() => {
    const type = new URLSearchParams(window.location.search).get('type');
    if (isNoteKind(type)) {
      setFilter(type);
      window.history.replaceState(null, '', '/work/notes');
    }
  }, [setFilter]);

  const all = useMemo(() => [...visits.items, ...cases.items, ...meetings.items], [visits.items, cases.items, meetings.items]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter((r) => filter === 'all' || r.kind === filter)
      .filter((r) => !q || [r.title, ...Object.values(obj(r.data)).map(text)].some((x) => (x ?? '').toLowerCase().includes(q)))
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  }, [all, filter, query]);

  const toTasks = async (r: LifeRecord, kind: NoteKind) => {
    const project = text(obj(r.data).project);
    try {
      const n = await linesToTasks(NOTE_STORE[kind], r, 'actions', todayISO(), projects.items.some((p) => p.id === project) ? project : null);
      toast.success(t('ln_tasks_created', { count: n }));
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  const states = [visits, cases, meetings];
  const failed = states.find((s) => s.status === 'error');

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_career')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing({ kind: filter === 'all' ? undefined : filter })}>{t('cr_add_note')}</Button>} />
      <CareerNav />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => void Promise.all([visitsStore.reload(), casesStore.reload(), meetingsStore.reload()])} />
      ) : states.some((s) => s.status !== 'ready') ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : all.length === 0 ? (
        <EmptyState icon="fileText" title={t('cr_notes_empty')} description={t('cr_notes_empty_hint')} action={{ label: t('cr_add_note'), onClick: () => setEditing({}), icon: 'plus' }} />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SegmentedControl label={t('cr_note_kind')} value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: f === 'all' ? t('ui_all') : t(NOTE_KIND_LABEL[f]) }))} />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('cr_search_notes')} className="sm:max-w-xs" />
          </div>
          {shown.length === 0 ? (
            <EmptyState compact icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : (
            <List label={t('cr_tab_notes')}>
              {shown.map((r) => {
                const kind = r.kind as NoteKind;
                const d = obj(r.data);
                const project = projects.items.find((p) => p.id === text(d.project));
                const preview = NOTE_FIELDS[kind].filter((f) => f.preview).map((f) => text(d[f.key])).find(Boolean);
                const photo = text(d.photo);
                const todo = lines(d.actions);
                return (
                  <ListItem
                    key={r.id}
                    leading={photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photo} alt="" className="h-12 w-12 rounded-md border border-border object-cover" />
                    ) : undefined}
                    title={r.title || t('ln_untitled')}
                    meta={[
                      filter === 'all' ? <Badge key="k">{t(NOTE_KIND_LABEL[kind])}</Badge> : null,
                      r.date ? <span key="d">{formatDate(r.date, locale, 'medium')}</span> : null,
                      project ? <span key="p">{project.name}</span> : null,
                      preview ? <span key="v" className="line-clamp-2 w-full">{preview}</span> : null,
                      isTasked(r, 'actions') ? <Badge key="t" tone="success">{t('ln_tasks_made')}</Badge> : null,
                    ].filter(Boolean)}
                    onClick={() => setEditing({ record: r })}
                    actions={[
                      ...(todo.length && !isTasked(r, 'actions') ? [{ label: t('ln_make_tasks', { count: todo.length }), icon: 'checkSquare', onSelect: () => void toTasks(r, kind) }] : []),
                      { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing({ record: r }) },
                      { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => remover[kind].remove(r.id, t('cr_note_deleted', { name: r.title || '' })) },
                    ]}
                  />
                );
              })}
            </List>
          )}
        </>
      )}

      <WorkNoteSheet open={editing !== null} record={editing?.record} kind={editing?.kind} onClose={() => setEditing(null)} />
    </div>
  );
}
