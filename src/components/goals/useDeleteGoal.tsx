'use client';

// Deleting a goal removes its targets too (asked first, undoable). Links from
// tasks, projects, habits and savings are cleared, not deleted.
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { tasksStore } from '@/lib/data/tables/tasks';
import { projectsStore } from '@/lib/data/tables/projects';
import { habitsStore } from '@/lib/data/tables/habits';
import { lifeGoalsStore, goalTargetsStore, savingsStore, type LifeGoal } from '@/lib/data/tables/lifeGoals';

export function useDeleteGoal(onDeleted?: () => void) {
  const t = useT();
  const toast = useToast();
  const targets = useTable(goalTargetsStore).items;
  const [target, setTarget] = useState<LifeGoal | null>(null);
  const own = target ? targets.filter((x) => x.life_goal_id === target.id) : [];

  const confirm = () => {
    if (!target) return;
    const goal = target;
    // Targets first, then the goal (the database would cascade anyway).
    const pending = [...own.map((x) => goalTargetsStore.removeLater(x.id)), lifeGoalsStore.removeLater(goal.id)];
    onDeleted?.();
    toast.undoable(t('goal_deleted', { title: goal.title }), {
      onUndo: () => pending.forEach((p) => p.undo()),
      onCommit: async () => {
        try {
          for (const p of pending) await p.commit();
          // The database cleared these links; refresh what is loaded.
          await Promise.all([tasksStore, projectsStore, habitsStore, savingsStore].map((s) => (s.getSnapshot().status === 'ready' ? s.reload() : undefined)));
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
      title={t('goal_delete_title', { title: target?.title ?? '' })}
      description={t('goal_delete_desc', { count: own.length })}
      confirmLabel={t('ui_delete')}
    />
  );
  return { askDelete: setTarget, dialog };
}
