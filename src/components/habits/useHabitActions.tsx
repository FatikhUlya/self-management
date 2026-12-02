'use client';

// Check-offs, archiving and deleting a habit, with the standard feedback.
import { useCallback, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { habitsStore, habitLogsStore, type Habit } from '@/lib/data/tables/habits';

export function useHabitActions() {
  const t = useT();
  const toast = useToast();
  const logs = useTable(habitLogsStore).items;
  const busy = useRef(new Set<string>());
  const [target, setTarget] = useState<Habit | null>(null);

  /** Checks or unchecks a habit on a day. Ignores taps while the same one is saving. */
  const toggle = useCallback(
    async (habit: Habit, date: string) => {
      const key = `${habit.id}|${date}`;
      if (busy.current.has(key)) return;
      busy.current.add(key);
      try {
        const existing = habitLogsStore.getSnapshot().items.filter((l) => l.habit_id === habit.id && l.date === date);
        if (existing.length) for (const l of existing) await habitLogsStore.remove(l.id);
        else await habitLogsStore.add({ habit_id: habit.id, date });
      } catch {
        toast.error(t('ui_save_failed'), () => void toggle(habit, date));
      } finally {
        busy.current.delete(key);
      }
    },
    [toast, t],
  );

  const setArchived = useCallback(
    async (habit: Habit, archived: boolean) => {
      try {
        await habitsStore.update(habit.id, { archived_at: archived ? new Date().toISOString() : null });
        toast.success(t(archived ? 'hab_archived_toast' : 'hab_restored_toast', { name: habit.name }));
      } catch {
        toast.error(t('ui_save_failed'), () => void setArchived(habit, archived));
      }
    },
    [toast, t],
  );

  const logCount = target ? logs.filter((l) => l.habit_id === target.id).length : 0;

  const confirmDelete = () => {
    if (!target) return;
    const habit = target;
    const pending = habitsStore.removeLater(habit.id);
    toast.undoable(t('hab_deleted', { name: habit.name }), {
      onUndo: pending.undo,
      onCommit: async () => {
        try {
          await pending.commit();
          // The database removed its check-offs too; refresh the cached copy.
          await habitLogsStore.reload();
        } catch {
          toast.error(t('ui_delete_failed'));
        }
      },
    });
  };

  const deleteDialog = (
    <ConfirmDialog
      open={Boolean(target)}
      onClose={() => setTarget(null)}
      onConfirm={confirmDelete}
      title={t('hab_delete_title', { name: target?.name ?? '' })}
      description={t('hab_delete_desc', { count: logCount })}
      confirmLabel={t('ui_delete')}
    />
  );

  return { toggle, setArchived, askDelete: setTarget, deleteDialog };
}
