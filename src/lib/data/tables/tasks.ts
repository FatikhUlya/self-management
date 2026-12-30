// Tasks: status, priority, grouping for the list views.
import { z } from 'zod';
import { createTableStore, type Item } from '../store';
import { toISODate } from '@/lib/date';
import type { TranslationKey } from '@/lib/i18n/id';

export type Task = Item<'tasks'>;

export const TASK_STATUSES = ['todo', 'doing', 'done', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABEL: Record<TaskStatus, TranslationKey> = {
  todo: 'task_status_todo',
  doing: 'task_status_doing',
  done: 'task_status_done',
  cancelled: 'task_status_cancelled',
};

// Stored capitalised, as the old app did (see migration 030).
export const TASK_PRIORITIES = ['High', 'Medium', 'Low'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_PRIORITY_LABEL: Record<TaskPriority, TranslationKey> = {
  High: 'task_priority_high',
  Medium: 'task_priority_medium',
  Low: 'task_priority_low',
};

export const TASK_ENERGY = ['low', 'medium', 'high'] as const;
export const TASK_ENERGY_LABEL: Record<(typeof TASK_ENERGY)[number], TranslationKey> = {
  low: 'task_energy_low',
  medium: 'task_energy_medium',
  high: 'task_energy_high',
};
/** Old rows hold "Low"/"Medium"/"High"; read either. */
export function taskEnergy(value: string | null): (typeof TASK_ENERGY)[number] | null {
  const v = value?.toLowerCase();
  return (TASK_ENERGY as readonly string[]).includes(v ?? '') ? (v as (typeof TASK_ENERGY)[number]) : null;
}

export const TASK_CONTEXTS = ['Deep Work', 'Shallow Work', 'Meetings', 'Learning', 'Errands'] as const;
export const TASK_CONTEXT_LABEL: Record<(typeof TASK_CONTEXTS)[number], TranslationKey> = {
  'Deep Work': 'task_ctx_deep',
  'Shallow Work': 'task_ctx_shallow',
  Meetings: 'task_ctx_meetings',
  Learning: 'task_ctx_learning',
  Errands: 'task_ctx_errands',
};

export const TASK_KINDS = ['Feature', 'Bugfix', 'Refactor', 'Chore', 'Research'] as const;
export const TASK_KIND_LABEL: Record<(typeof TASK_KINDS)[number], TranslationKey> = {
  Feature: 'task_kind_feature',
  Bugfix: 'task_kind_bugfix',
  Refactor: 'task_kind_refactor',
  Chore: 'task_kind_chore',
  Research: 'task_kind_research',
};

const taskSchema = z.object({
  title: z.string().trim().min(1, 'ui_required'),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  due: z.string().nullish(),
  start_time: z.string().nullish(),
  end_time: z.string().nullish(),
  estimated_minutes: z.number().int().min(0).max(10000).nullish(),
});

export const tasksStore = createTableStore('tasks', {
  orderBy: { column: 'created_at' },
  validate: (t) => {
    taskSchema.parse({ ...t, status: t.status ?? 'todo', priority: t.priority ?? 'Medium' });
  },
});

export function isOpen(t: Task): boolean {
  return t.status !== 'done' && t.status !== 'cancelled';
}

/**
 * The local day a task was finished, null when it is not done. Tasks from the
 * old app can lack completed_at; those count on their due date.
 */
export function finishedOn(t: Pick<Task, 'status' | 'completed_at' | 'due'>): string | null {
  if (t.status !== 'done') return null;
  return t.completed_at ? toISODate(new Date(t.completed_at)) : t.due;
}

const PRIORITY_RANK: Record<string, number> = { High: 0, Medium: 1, Low: 2 };

/** Order inside a group: time, then priority, then manual order, then age. */
export function compareTasks(a: Task, b: Task): number {
  return (
    (a.start_time ?? '99').localeCompare(b.start_time ?? '99') ||
    (PRIORITY_RANK[a.priority ?? 'Medium'] ?? 1) - (PRIORITY_RANK[b.priority ?? 'Medium'] ?? 1) ||
    (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
    (a.created_at ?? '').localeCompare(b.created_at ?? '')
  );
}

export type TaskGroupKey = 'overdue' | 'today' | 'upcoming' | 'someday' | 'done';

/** Which list group an open task belongs to on a given day. */
export function taskGroup(t: Task, today: string): TaskGroupKey {
  if (!isOpen(t)) return 'done';
  if (!t.due) return 'someday';
  if (t.due < today) return 'overdue';
  if (t.due === today) return 'today';
  return 'upcoming';
}
