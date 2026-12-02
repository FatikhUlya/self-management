'use client';

// Deleting a project: confirm first (it has tasks and milestones), then
// hide it with Undo. Its tasks stay, without a project; its milestones go.
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { projectsStore, milestonesStore, milestoneData, type Project } from '@/lib/data/tables/projects';
import { tasksStore } from '@/lib/data/tables/tasks';

export function useDeleteProject(onDeleted?: () => void) {
  const t = useT();
  const toast = useToast();
  const tasks = useTable(tasksStore).items;
  const milestones = useTable(milestonesStore).items;
  const [target, setTarget] = useState<Project | null>(null);

  const taskCount = target ? tasks.filter((x) => x.project_id === target.id).length : 0;
  const ownMilestones = target ? milestones.filter((m) => milestoneData(m).project === target.id) : [];

  const confirm = () => {
    if (!target) return;
    const project = target;
    const pending = [projectsStore.removeLater(project.id), ...ownMilestones.map((m) => milestonesStore.removeLater(m.id))];
    onDeleted?.();
    toast.undoable(t('proj_deleted', { name: project.name }), {
      onUndo: () => pending.forEach((p) => p.undo()),
      onCommit: async () => {
        try {
          for (const p of pending) await p.commit();
          // The database cleared the tasks' project; refresh the cached copy.
          await tasksStore.reload();
        } catch {
          toast.error(t('ui_delete_failed'));
        }
      },
    });
  };

  const dialog = (
    <ConfirmDialog
      open={Boolean(target)}
      onClose={() => setTarget(null)}
      onConfirm={confirm}
      title={t('proj_delete_title', { name: target?.name ?? '' })}
      description={t('proj_delete_desc', { tasks: taskCount, milestones: ownMilestones.length })}
      confirmLabel={t('ui_delete')}
    />
  );

  return { askDelete: setTarget, dialog };
}
