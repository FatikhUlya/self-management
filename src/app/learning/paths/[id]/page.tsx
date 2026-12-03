'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { SubjectSheet } from '@/components/learning/SubjectSheet';
import { ModuleSheet } from '@/components/learning/ModuleSheet';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { subjectsStore, modulesStore, modulesOf, moveModule, plainText, type Module } from '@/lib/data/tables/learning';

export default function PathDetailPage() {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const subjects = useTable(subjectsStore);
  const modules = useTable(modulesStore);
  const moduleActions = useTableActions(modulesStore);
  const [editingPath, setEditingPath] = useState(false);
  const [editing, setEditing] = useState<Module | null | undefined>(undefined);
  const [deleting, setDeleting] = useState(false);

  const subject = subjects.items.find((s) => s.id === id);
  const list = useMemo(() => modulesOf(modules.items, id), [modules.items, id]);
  const done = list.filter((m) => m.is_completed).length;

  const move = async (i: number, by: -1 | 1) => {
    try {
      await moveModule(list, i, by);
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  if (subjects.status === 'error' || modules.status === 'error') {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('ln_tab_paths')} back="/learning/paths" />
        <ErrorState description={(subjects.error ?? modules.error)?.message} onRetry={() => void Promise.all([subjectsStore.reload(), modulesStore.reload()])} />
      </div>
    );
  }
  if (subjects.status !== 'ready' || modules.status !== 'ready') {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('ln_tab_paths')} back="/learning/paths" />
        <SkeletonList rows={4} label={t('ui_loading')} />
      </div>
    );
  }
  if (!subject) {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('ln_tab_paths')} back="/learning/paths" />
        <EmptyState icon="search" title={t('ln_path_not_found')} action={{ label: t('ln_all_paths'), href: '/learning/paths' }} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={subject.title}
        back="/learning/paths"
        actions={<Button variant="primary" icon="plus" onClick={() => setEditing(null)}>{t('ln_add_module')}</Button>}
      />

      <Card className="space-y-3">
        {subject.description && <p className="whitespace-pre-line text-sm text-fg">{subject.description}</p>}
        {list.length > 0 && <ProgressBar value={done} max={list.length} label={t('ln_progress')} detail={t('ln_modules_done', { done, total: list.length })} />}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon="edit" onClick={() => setEditingPath(true)}>{t('ln_edit_path')}</Button>
          <Button size="sm" variant="ghost" icon="trash" onClick={() => setDeleting(true)}>{t('ln_delete_path')}</Button>
        </div>
      </Card>

      {list.length === 0 ? (
        <EmptyState icon="fileText" title={t('ln_modules_empty')} description={t('ln_modules_empty_hint')} action={{ label: t('ln_add_module'), onClick: () => setEditing(null), icon: 'plus' }} />
      ) : (
        <List label={t('ln_modules')}>
          {list.map((m, i) => {
            const preview = plainText(m.content_material);
            return (
              <ListItem
                key={m.id}
                leading={
                  <Checkbox
                    checked={Boolean(m.is_completed)}
                    onCheckedChange={(v) => void moduleActions.update(m.id, { is_completed: v })}
                    aria-label={t('ln_module_done', { name: m.title })}
                  />
                }
                href={`/learning/paths/${subject.id}/modules/${m.id}`}
                title={<span><span className="tabular-nums text-fg-muted">{i + 1}. </span>{m.title}</span>}
                done={Boolean(m.is_completed)}
                meta={preview ? [<span key="p" className="line-clamp-1">{preview}</span>] : undefined}
                actions={[
                  { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(m) },
                  ...(i > 0 ? [{ label: t('hl_move_up'), icon: 'arrowUp', onSelect: () => void move(i, -1) }] : []),
                  ...(i < list.length - 1 ? [{ label: t('hl_move_down'), icon: 'arrowDown', onSelect: () => void move(i, 1) }] : []),
                  { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => moduleActions.remove(m.id, t('ln_module_deleted', { name: m.title })) },
                ]}
              />
            );
          })}
        </List>
      )}

      <SubjectSheet open={editingPath} subject={subject} onClose={() => setEditingPath(false)} />
      <ModuleSheet open={editing !== undefined} module={editing} subjectId={subject.id} nextOrder={list.length ? Math.max(...list.map((m) => m.order_index ?? 0)) + 1 : 0} onClose={() => setEditing(undefined)} />
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          setDeleting(false);
          try {
            await subjectsStore.remove(subject.id);
            toast.success(t('ln_path_deleted', { name: subject.title }));
            router.push('/learning/paths');
          } catch {
            toast.error(t('ui_delete_failed'));
          }
        }}
        title={t('ui_confirm_delete_title', { name: subject.title })}
        description={t('ln_path_delete_hint', { count: list.length })}
        confirmLabel={t('ui_delete')}
      />
    </div>
  );
}
