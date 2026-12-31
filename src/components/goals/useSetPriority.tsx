'use client';

// A goal is the priority of one year at most. Making it another year's
// priority moves it out of the old year's plan, so that is asked first.
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { MAX_FOCUS, hasFocusRoom, lifeGoalsStore, setPriority, type LifeGoal } from '@/lib/data/tables/lifeGoals';

interface Pending {
  goal: LifeGoal;
  year: number;
  after?: () => void;
}

export function useSetPriority() {
  const t = useT();
  const toast = useToast();
  const [pending, setPending] = useState<Pending | null>(null);

  const apply = async ({ goal, year, after }: Pending, on: boolean) => {
    try {
      await setPriority(lifeGoalsStore.getSnapshot().items, goal, year, on);
      after?.();
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  /** Sets or clears `goal` as `year`'s priority; `after` runs once it is saved. */
  const toggle = (goal: LifeGoal, year: number, on: boolean, after?: () => void) => {
    if (on && !hasFocusRoom(lifeGoalsStore.getSnapshot().items, goal, year)) {
      toast.info(t('goal_focus_full', { max: MAX_FOCUS, year }));
      return Promise.resolve();
    }
    if (on && goal.priority_year && goal.priority_year !== year) {
      setPending({ goal, year, after });
      return Promise.resolve();
    }
    return apply({ goal, year, after }, on);
  };

  const from = pending?.goal.priority_year ?? 0;
  const dialog = (
    <ConfirmDialog
      open={Boolean(pending)}
      onClose={() => setPending(null)}
      onConfirm={() => (pending ? apply(pending, true) : undefined)}
      tone="primary"
      title={t('goal_move_priority_title', { year: pending?.year ?? 0 })}
      description={t('goal_move_priority_desc', { title: pending?.goal.title ?? '', from })}
      confirmLabel={t('goal_move_priority_confirm', { year: pending?.year ?? 0 })}
    />
  );

  return { toggle, dialog };
}
