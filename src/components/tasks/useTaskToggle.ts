'use client';

// Checking a task off, the same in every list. A done task leaves the list at
// once, so the toast offers Undo, which puts back the status it had.
import { useCallback } from 'react';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import type { TableActions } from '@/lib/data/useTableActions';
import type { Task } from '@/lib/data/tables/tasks';

export function useTaskToggle(actions: Pick<TableActions<'tasks'>, 'update'>) {
  const t = useT();
  const toast = useToast();
  return useCallback(
    async (task: Task, done: boolean) => {
      const before = { status: task.status, completed_at: task.completed_at };
      const saved = await actions.update(task.id, done ? { status: 'done', completed_at: new Date().toISOString() } : { status: 'todo', completed_at: null });
      if (saved && done) {
        toast.undoable(t('task_done_toast', { title: task.title }), {
          onUndo: () => void actions.update(task.id, before),
          onCommit: () => undefined,
        });
      }
    },
    [actions, t, toast],
  );
}
