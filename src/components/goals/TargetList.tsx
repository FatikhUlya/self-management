'use client';

// Targets of one goal in one period: check off, make a task (day targets), delete; add inline.
import { useState } from 'react';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { IconButton } from '@/components/ui/IconButton';
import { Badge } from '@/components/ui/Badge';
import { Menu } from '@/components/ui/Menu';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';
import { tasksStore } from '@/lib/data/tables/tasks';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  goalTargetsStore, makeTaskFromTarget, toggleTarget, type GoalTarget, type TargetPeriod,
} from '@/lib/data/tables/lifeGoals';

interface TargetListProps {
  goalId: string;
  type: TargetPeriod;
  start: string;
  items: GoalTarget[];
  /** Placeholder of the add field, e.g. "Target minggu ini…" */
  placeholder: string;
  addLabel: string;
  className?: string;
}

export function TargetList({ goalId, type, start, items, placeholder, addLabel, className }: TargetListProps) {
  const t = useT();
  const toast = useToast();
  const actions = useTableActions(goalTargetsStore);
  // Loaded for the "Task" badge and to keep a target and its task in step.
  const tasks = useTable(tasksStore).items;
  const [title, setTitle] = useState('');

  const toggle = (target: GoalTarget, done: boolean) =>
    toggleTarget(target, done).catch(() => toast.error(t('ui_save_failed'), () => toggle(target, done)));
  const makeTask = (target: GoalTarget) =>
    makeTaskFromTarget(target)
      .then(() => toast.success(t('goal_task_made')))
      .catch(() => toast.error(t('ui_save_failed'), () => makeTask(target)));

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (!value) return;
    setTitle('');
    const saved = await actions.add({ life_goal_id: goalId, period_type: type, period_start: start, title: value, done: false });
    if (!saved) setTitle(value);
  };

  return (
    <div className={cn('space-y-2', className)}>
      {items.length > 0 && (
        <ul className="divide-y divide-border">
          {items.map((target) => {
            const linked = target.task_id ? tasks.find((x) => x.id === target.task_id) : undefined;
            return (
              <li key={target.id} className="flex min-h-11 items-center gap-3 py-1">
                <Checkbox
                  checked={Boolean(target.done)}
                  onCheckedChange={(v) => void toggle(target, v)}
                  aria-label={target.done ? t('goal_target_mark_open', { title: target.title }) : t('goal_target_mark_done', { title: target.title })}
                />
                <span className={cn('min-w-0 flex-1 break-words text-sm', target.done ? 'text-fg-muted line-through' : 'text-fg')}>
                  {target.title}
                  {target.target_value != null && (
                    <span className="ml-2 tabular-nums text-fg-muted">
                      {target.current_value ?? 0}/{target.target_value} {target.unit ?? ''}
                    </span>
                  )}
                </span>
                {linked && <Badge tone="primary">{t('goal_task_badge')}</Badge>}
                <Menu
                  actions={[
                    ...(type === 'day' && !linked ? [{ label: t('goal_make_task'), icon: 'checkSquare', onSelect: () => void makeTask(target) }] : []),
                    { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(target.id, t('goal_target_deleted', { title: target.title })) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}
      <form onSubmit={add} className="flex items-center gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={placeholder} aria-label={addLabel} className="min-w-0 flex-1" />
        <IconButton type="submit" icon="plus" label={addLabel} variant="secondary" disabled={!title.trim()} />
      </form>
    </div>
  );
}
