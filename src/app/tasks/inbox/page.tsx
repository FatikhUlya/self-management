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
import { ProcessNotes } from '@/components/tasks/ProcessNotes';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatTimestamp } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import type { TranslationKey } from '@/lib/i18n/id';
import { notesStore, convertedHref, convertedTo, noteView, type ConvertedTable, type Note, type NoteView } from '@/lib/data/tables/inbox';

const VIEWS = ['active', 'kept', 'archived'] as const satisfies readonly NoteView[];
const EMPTY: Record<NoteView, TranslationKey> = { active: 'inbox_empty', kept: 'inbox_empty_kept', archived: 'inbox_empty_archived' };
const BECAME: Record<ConvertedTable, TranslationKey> = {
  tasks: 'inbox_became_task',
  projects: 'inbox_became_project',
  transactions: 'inbox_became_transaction',
  debts: 'inbox_became_debt',
  journals: 'inbox_became_journal',
  self_profile_items: 'inbox_became_profile',
  ideas: 'inbox_became_note',
};

export default function InboxPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const { items, status, error } = useTable(notesStore);
  const actions = useTableActions(notesStore);
  const [view, setView] = usePersistentState<NoteView>('tasks:inbox:view', 'active', VIEWS);
  const [quick, setQuick] = useState('');
  const [sheet, setSheet] = useState<{ open: boolean; note: Note | null }>({ open: false, note: null });
  const [processing, setProcessing] = useState<string | null>(null);

  const newest = items.slice().sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  const active = newest.filter((n) => noteView(n) === 'active');
  const shown = newest.filter((n) => noteView(n) === view);

  const addQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title) return;
    setQuick('');
    if (!(await actions.add({ title, status: 'active' }))) setQuick(title);
  };

  const restore = (n: Note) => {
    const kept = noteView(n) === 'kept';
    void actions.update(n.id, { status: 'active', ...(kept ? { converted_to: null } : {}) }).then((ok) => ok && toast.success(t('inbox_restored')));
  };
  const archive = (n: Note) => {
    void actions.update(n.id, { status: 'archived', ...(noteView(n) === 'kept' ? { converted_to: null } : {}) }).then((ok) => {
      if (ok) toast.undoable(t('inbox_archived'), { onUndo: () => void actions.update(n.id, { status: n.status, converted_to: n.converted_to }), onCommit: () => undefined });
    });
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
          { value: 'kept', label: t('inbox_view_kept') },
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
          title={t(EMPTY[view])}
          description={view === 'active' ? t('inbox_empty_hint') : view === 'kept' ? t('inbox_empty_kept_hint') : undefined}
        />
      ) : (
        <List label={t('task_tab_inbox')}>
          {shown.map((n) => {
            const conv = convertedTo(n);
            const href = conv && convertedHref(conv);
            return (
              <ListItem
                key={n.id}
                title={n.title}
                meta={[
                  n.created_at ? <span key="c">{formatTimestamp(n.created_at, locale)}</span> : null,
                  n.notes ? <span key="n" className="line-clamp-1">{n.notes}</span> : null,
                  conv && view !== 'kept' ? <Badge key="v" tone="success">{t(BECAME[conv.table])}</Badge> : null,
                ].filter(Boolean)}
                onClick={() => setSheet({ open: true, note: n })}
                trailing={
                  view === 'active' ? (
                    <Button size="sm" variant="secondary" onClick={() => setProcessing(n.id)}>
                      {t('inbox_process')}
                    </Button>
                  ) : undefined
                }
                actions={[
                  { label: t('ui_edit'), icon: 'edit', onSelect: () => setSheet({ open: true, note: n }) },
                  ...(view !== 'active' ? [{ label: t('inbox_restore'), icon: 'undo', onSelect: () => restore(n) }] : []),
                  ...(view !== 'archived' ? [{ label: t('inbox_archive'), icon: 'package', onSelect: () => archive(n) }] : []),
                  ...(href ? [{ label: t('inbox_open_result'), icon: 'externalLink', onSelect: () => router.push(href) }] : []),
                  { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(n.id, t('inbox_deleted')) },
                ]}
              />
            );
          })}
        </List>
      )}

      <NoteSheet open={sheet.open} note={sheet.note} onClose={() => setSheet((s) => ({ ...s, open: false }))} />
      <ProcessNotes notes={active} current={processing} onChange={setProcessing} />
    </div>
  );
}
