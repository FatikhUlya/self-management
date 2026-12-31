// Annual goals: one library per life area, one to three focus goals a year (one per area),
// broken down into targets per year, quarter, month, week and day.
import { z } from 'zod';
import { createTableStore, type Item } from '../store';
import { tasksStore } from './tasks';
import { AREA } from '@/lib/areas';
import { getPeriod, type PeriodType } from '@/lib/period';
import type { TranslationKey } from '@/lib/i18n/id';

export type LifeGoal = Item<'life_goals'>;
export type GoalTarget = Item<'goal_targets'>;
export type Savings = Item<'financial_goals'>;

export const GOAL_CATEGORIES = ['finance', 'health', 'career', 'business', 'relationship', 'spiritual', 'learning', 'lifestyle'] as const;
export type GoalCategory = (typeof GOAL_CATEGORIES)[number];
const fromArea = <K extends 'label' | 'icon'>(k: K) =>
  Object.fromEntries(GOAL_CATEGORIES.map((c) => [c, AREA[c][k]])) as Record<GoalCategory, (typeof AREA)[GoalCategory][K]>;
export const GOAL_CATEGORY_LABEL = fromArea('label');
export const GOAL_CATEGORY_ICON = fromArea('icon');

export const GOAL_STATUSES = ['idea', 'active', 'achieved', 'dropped'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export const GOAL_STATUS_LABEL: Record<GoalStatus, TranslationKey> = {
  idea: 'goal_status_idea',
  active: 'goal_status_active',
  achieved: 'goal_status_achieved',
  dropped: 'goal_status_dropped',
};
export const statusOf = (g: LifeGoal): GoalStatus => ((GOAL_STATUSES as readonly string[]).includes(g.status ?? '') ? (g.status as GoalStatus) : 'idea');
export const categoryOf = (g: LifeGoal): GoalCategory =>
  (GOAL_CATEGORIES as readonly string[]).includes(g.category) ? (g.category as GoalCategory) : 'lifestyle';

const goalSchema = z.object({
  title: z.string().trim().min(1, 'ui_required'),
  category: z.enum(GOAL_CATEGORIES),
  status: z.enum(GOAL_STATUSES),
});

export const lifeGoalsStore = createTableStore('life_goals', {
  orderBy: { column: 'created_at' },
  validate: (g) => {
    goalSchema.parse({ ...g, status: g.status ?? 'idea' });
  },
});
export const goalTargetsStore = createTableStore('goal_targets', { orderBy: { column: 'created_at' } });
export const savingsStore = createTableStore('financial_goals', { orderBy: { column: 'created_at' } });

/** Goals a task, project or habit can be linked to: not dropped. */
export function linkableGoals(goals: LifeGoal[]): LifeGoal[] {
  return goals.filter((g) => g.status !== 'dropped');
}

export const TARGET_PERIODS = ['year', 'quarter', 'month', 'week', 'day', 'none'] as const;
export type TargetPeriod = (typeof TARGET_PERIODS)[number];
export const CASCADE_PERIODS = ['quarter', 'month', 'week', 'day'] as const satisfies readonly PeriodType[];
export type CascadePeriod = (typeof CASCADE_PERIODS)[number];
export const TARGET_PERIOD_LABEL: Record<TargetPeriod, TranslationKey> = {
  year: 'goal_tp_year',
  quarter: 'goal_tp_quarter',
  month: 'goal_tp_month',
  week: 'goal_tp_week',
  day: 'goal_tp_day',
  none: 'goal_tp_none',
};
/** The period one level up, whose targets are shown as context. */
export const PARENT_PERIOD: Record<CascadePeriod, 'year' | CascadePeriod> = { quarter: 'year', month: 'quarter', week: 'month', day: 'week' };

/** First day of the period containing `date` (week = Monday). "none" has no period. */
export function periodStart(type: TargetPeriod, date: string): string {
  if (type === 'none') return date;
  return getPeriod(type, date).start;
}

export function targetsOf(targets: GoalTarget[], goalId: string, type?: TargetPeriod, start?: string): GoalTarget[] {
  return targets
    .filter((t) => t.life_goal_id === goalId && (!type || t.period_type === type) && (!start || t.period_start === start))
    .sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
}

/** Progress 0–100 from the metric, if the goal has one. */
export function metricProgress(g: LifeGoal): number | null {
  const { metric_start: s, metric_target: target, metric_current: c } = g;
  if (target == null || c == null) return null;
  const start = s ?? 0;
  if (target === start) return c >= target ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round(((c - start) / (target - start)) * 100)));
}

/** A year has one to this many focus goals, each in its own area. Older years may have more; those stay. */
export const MAX_FOCUS = 3;
/** Whether `goal` can become a focus: there is room, or it replaces the one of its area. */
export function hasFocusRoom(goals: LifeGoal[], goal: LifeGoal, year: number): boolean {
  const now = prioritiesOf(goals, year);
  return now.size < MAX_FOCUS || now.has(categoryOf(goal));
}

/** The focus goals (priority_year) of a year, by area. */
export function prioritiesOf(goals: LifeGoal[], year: number): Map<GoalCategory, LifeGoal> {
  const map = new Map<GoalCategory, LifeGoal>();
  for (const g of goals) if (g.priority_year === year) map.set(categoryOf(g), g);
  return map;
}

/**
 * Makes `goal` the area's priority for `year` (or removes it). The previous
 * priority goes back to the library first, so the one-per-area rule holds.
 */
export async function setPriority(goals: LifeGoal[], goal: LifeGoal, year: number, on: boolean): Promise<void> {
  if (on) {
    const current = prioritiesOf(goals, year).get(categoryOf(goal));
    if (current && current.id !== goal.id) {
      await lifeGoalsStore.update(current.id, { priority_year: null, status: statusOf(current) === 'active' ? 'idea' : current.status });
    }
    await lifeGoalsStore.update(goal.id, { priority_year: year, status: statusOf(goal) === 'idea' ? 'active' : goal.status, needs_review: false });
  } else {
    await lifeGoalsStore.update(goal.id, { priority_year: null, status: statusOf(goal) === 'active' ? 'idea' : goal.status });
  }
}

/** Checks a target off, and the task made from it with it. */
export async function toggleTarget(target: GoalTarget, done: boolean): Promise<void> {
  await goalTargetsStore.update(target.id, { done });
  if (target.task_id) await tasksStore.load();
  const task = target.task_id ? tasksStore.get(target.task_id) : undefined;
  const taskDone = task?.status === 'done';
  if (task && taskDone !== done) {
    await tasksStore.update(task.id, done ? { status: 'done', completed_at: new Date().toISOString() } : { status: 'todo', completed_at: null });
  }
}

/** A day target becomes a task due that day, linked to the goal. */
export async function makeTaskFromTarget(target: GoalTarget): Promise<void> {
  await tasksStore.load();
  if (target.task_id && tasksStore.get(target.task_id)) return;
  const task = await tasksStore.add({
    title: target.title,
    due: target.period_type === 'day' ? target.period_start : null,
    status: target.done ? 'done' : 'todo',
    priority: 'Medium',
    life_goal_id: target.life_goal_id,
  });
  await goalTargetsStore.update(target.id, { task_id: task.id });
}

/** Puts a target in step with the task made from it (the task is the truth). */
function follow(taskId: string, done: boolean) {
  for (const t of goalTargetsStore.getSnapshot().items) {
    if (t.task_id === taskId && Boolean(t.done) !== done) void goalTargetsStore.update(t.id, { done }).catch(() => undefined);
  }
}

/**
 * A task checked off anywhere checks off the target it came from. Once both
 * lists are loaded, targets are also matched to their tasks (changes made on
 * another device or while the targets were not loaded).
 */
export function startGoalTaskSync(): () => void {
  let reconciled = false;
  const reconcile = () => {
    const tasks = tasksStore.getSnapshot();
    const targets = goalTargetsStore.getSnapshot();
    if (tasks.status !== 'ready' || targets.status !== 'ready') {
      reconciled = false;
      return;
    }
    if (reconciled) return;
    reconciled = true;
    for (const t of targets.items) {
      const task = t.task_id ? tasks.items.find((x) => x.id === t.task_id) : undefined;
      if (task) follow(task.id, task.status === 'done');
    }
  };
  const offWrite = tasksStore.onWrite((e) => {
    if (e.op !== 'update' || !('status' in e.patch)) return;
    const { id, status } = e.item;
    void goalTargetsStore.load().then(() => follow(id, status === 'done'));
  });
  const offTasks = tasksStore.subscribe(reconcile);
  const offTargets = goalTargetsStore.subscribe(reconcile);
  reconcile();
  return () => {
    offWrite();
    offTasks();
    offTargets();
  };
}

// Compass (vision, mission, values …): one "profile" note per account.
export const profileStore = createTableStore('life_records', { filter: { kind: 'profile' }, orderBy: { column: 'created_at' } });
export const COMPASS_FIELDS = ['vision', 'mission', 'values', 'success', 'contribution'] as const;
export type CompassField = (typeof COMPASS_FIELDS)[number];
export type Compass = Partial<Record<CompassField, string>>;
