'use client';

// Pick an area's priority for the year: from the library, or a new goal.
import { useState } from 'react';
import Link from 'next/link';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { useSetPriority } from './useSetPriority';
import {
  lifeGoalsStore, categoryOf, setPriority, statusOf, GOAL_CATEGORY_LABEL, GOAL_STATUS_LABEL, type GoalCategory, type LifeGoal,
} from '@/lib/data/tables/lifeGoals';

export function PriorityPicker({ category, year, onClose }: { category: GoalCategory | null; year: number; onClose: () => void }) {
  const t = useT();
  const toast = useToast();
  const goals = useTable(lifeGoalsStore).items;
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const priority = useSetPriority();
  const choices = category
    ? goals.filter((g) => categoryOf(g) === category && statusOf(g) !== 'dropped' && statusOf(g) !== 'achieved' && g.priority_year !== year)
    : [];

  const pick = async (goal: LifeGoal) => {
    setBusy(true);
    try {
      await priority.toggle(goal, year, true, onClose);
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setBusy(false);
    }
  };

  const addAndPick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category || !title.trim()) return;
    setBusy(true);
    try {
      const goal = await lifeGoalsStore.add({ title: title.trim(), category, status: 'idea' });
      await setPriority(lifeGoalsStore.getSnapshot().items, goal, year, true);
      setTitle('');
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={Boolean(category)}
      onClose={onClose}
      title={category ? t('goal_pick_title', { area: t(GOAL_CATEGORY_LABEL[category]), year }) : ''}
      description={t('goal_pick_hint')}
    >
      <div className="space-y-4">
        {choices.length > 0 ? (
          <ul className="divide-y divide-border rounded-md border border-border">
            {choices.map((g) => (
              <li key={g.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-base text-fg">{g.title}</p>
                  <p className="text-sm text-fg-muted">{t(GOAL_STATUS_LABEL[statusOf(g)])}{g.priority_year ? ` · ${t('goal_priority_of', { year: g.priority_year })}` : ''}</p>
                </div>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void pick(g)}>{t('goal_choose')}</Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">{t('goal_pick_empty')}</p>
        )}
        <form onSubmit={addAndPick} className="space-y-2">
          <label className="block text-sm font-medium text-fg" htmlFor="new-priority">{t('goal_pick_new')}</label>
          <div className="flex gap-2">
            <Input id="new-priority" value={title} onChange={(e) => setTitle(e.target.value)} className="min-w-0 flex-1" placeholder={t('goal_title_placeholder')} />
            <Button type="submit" variant="primary" disabled={!title.trim()} loading={busy}>{t('ui_add')}</Button>
          </div>
        </form>
        <Link href="/goals/library" className="inline-block text-sm font-medium text-primary-text hover:underline">{t('goal_open_library')}</Link>
      </div>
      {priority.dialog}
    </Sheet>
  );
}
