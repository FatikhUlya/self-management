'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { LearningNav } from '@/components/learning/LearningNav';
import { SubjectSheet } from '@/components/learning/SubjectSheet';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { subjectsStore, modulesStore, modulesOf, type Subject } from '@/lib/data/tables/learning';

export default function PathsPage() {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const subjects = useTable(subjectsStore);
  const modules = useTable(modulesStore);
  const [editing, setEditing] = useState<Subject | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Subject | null>(null);

  const rows = useMemo(
    () => subjects.items.map((s) => {
      const list = modulesOf(modules.items, s.id);
      return { s, total: list.length, done: list.filter((m) => m.is_completed).length };
    }),
    [subjects.items, modules.items],
  );

  const remove = async (s: Subject) => {
    try {
      await subjectsStore.remove(s.id);
      toast.success(t('ln_path_deleted', { name: s.title }));
    } catch {
      toast.error(t('ui_delete_failed'));
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_learning')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing(null)}>{t('ln_add_path')}</Button>} />
      <LearningNav />

      {subjects.status === 'error' || modules.status === 'error' ? (
        <ErrorState description={(subjects.error ?? modules.error)?.message} onRetry={() => void Promise.all([subjectsStore.reload(), modulesStore.reload()])} />
      ) : subjects.status !== 'ready' || modules.status !== 'ready' ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : rows.length === 0 ? (
        <EmptyState icon="bookOpen" title={t('ln_paths_empty')} description={t('ln_paths_empty_hint')} action={{ label: t('ln_add_path'), onClick: () => setEditing(null), icon: 'plus' }} />
      ) : (
        <List label={t('ln_tab_paths')}>
          {rows.map(({ s, total, done }) => (
            <ListItem
              key={s.id}
              href={`/learning/paths/${s.id}`}
              title={s.title}
              meta={[
                s.description ? <span key="d" className="line-clamp-1 w-full">{s.description}</span> : null,
                <span key="c" className="w-full">
                  {total ? <ProgressBar value={done} max={total} label={t('ln_modules_done', { done, total })} detail={`${done}/${total}`} className="max-w-xs" /> : t('ln_no_modules')}
                </span>,
              ].filter(Boolean)}
              actions={[
                { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(s) },
                { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => (total ? setDeleting(s) : void remove(s)) },
              ]}
            />
          ))}
        </List>
      )}

      <SubjectSheet open={editing !== undefined} subject={editing} onClose={() => setEditing(undefined)} onCreated={(s) => router.push(`/learning/paths/${s.id}`)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          const s = deleting;
          setDeleting(null);
          if (s) await remove(s);
        }}
        title={t('ui_confirm_delete_title', { name: deleting?.title ?? '' })}
        description={deleting ? t('ln_path_delete_hint', { count: modulesOf(modules.items, deleting.id).length }) : undefined}
        confirmLabel={t('ui_delete')}
      />
    </div>
  );
}
