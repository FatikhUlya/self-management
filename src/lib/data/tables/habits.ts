// Habits and their daily check-offs, plus the numbers every Habit view shows.
import { z } from 'zod';
import { createTableStore, type Item } from '../store';
import { addDays, daysBetween, startOfWeek, toISODate } from '@/lib/date';

export type Habit = Item<'habits'>;
export type HabitLog = Item<'habit_logs'>;

export const HABIT_FREQUENCIES = ['daily', 'weekly'] as const;
export type HabitFrequency = (typeof HABIT_FREQUENCIES)[number];

const habitSchema = z.object({
  name: z.string().trim().min(1, 'ui_required'),
  frequency: z.enum(HABIT_FREQUENCIES),
  target_per_week: z.number().int().min(1).max(7),
});

export const habitsStore = createTableStore('habits', {
  orderBy: { column: 'created_at' },
  validate: (h) => {
    habitSchema.parse({ ...h, frequency: frequencyOf(h), target_per_week: targetOf(h) });
  },
});
export const habitLogsStore = createTableStore('habit_logs', { orderBy: { column: 'date' } });

export const frequencyOf = (h: Pick<Habit, 'frequency'>): HabitFrequency => (h.frequency === 'weekly' ? 'weekly' : 'daily');
/** Times per week; daily habits are 7. */
export const targetOf = (h: Pick<Habit, 'frequency' | 'target_per_week'>): number =>
  frequencyOf(h) === 'daily' ? 7 : Math.min(Math.max(h.target_per_week ?? 3, 1), 7);

export const isArchived = (h: Habit) => Boolean(h.archived_at);

/** Manual order first, then oldest first. */
export function compareHabits(a: Habit, b: Habit): number {
  return (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || (a.created_at ?? '').localeCompare(b.created_at ?? '');
}

/** Check-offs by habit: habit id → set of dates. */
export type LogIndex = Map<string, Set<string>>;
export function indexLogs(logs: HabitLog[]): LogIndex {
  const index: LogIndex = new Map();
  for (const l of logs) {
    let set = index.get(l.habit_id);
    if (!set) index.set(l.habit_id, (set = new Set()));
    set.add(l.date);
  }
  return index;
}
export const isDoneOn = (index: LogIndex, habitId: string, date: string) => Boolean(index.get(habitId)?.has(date));

/** Check-offs in the week of `date`, up to and including that day. */
export function weekCount(index: LogIndex, habitId: string, date: string): number {
  const dates = index.get(habitId);
  if (!dates) return 0;
  let n = 0;
  for (let d = startOfWeek(date); d <= date; d = addDays(d, 1)) if (dates.has(d)) n++;
  return n;
}

/** Whether a habit counts on a day: it existed (or was checked) and was not archived yet. */
export function activeOn(h: Habit, index: LogIndex, date: string): boolean {
  const created = h.created_at ? toISODate(new Date(h.created_at)) : '0000-00-00';
  const archived = h.archived_at ? toISODate(new Date(h.archived_at)) : null;
  if (archived && archived <= date && !isDoneOn(index, h.id, date)) return false;
  return created <= date || isDoneOn(index, h.id, date);
}

/**
 * Whether nothing more is needed on that day: checked that day, or (weekly
 * habit) the week's target was already met.
 */
export function satisfiedOn(h: Habit, index: LogIndex, date: string): boolean {
  if (isDoneOn(index, h.id, date)) return true;
  return frequencyOf(h) === 'weekly' && weekCount(index, h.id, date) >= targetOf(h);
}

/** Not checked on that day, but the weekly target is already met: nothing is waiting. */
export function weekTargetMet(h: Habit, index: LogIndex, date: string): boolean {
  return !isDoneOn(index, h.id, date) && satisfiedOn(h, index, date);
}

/** How many of the habits that count on a day are satisfied. Every page that shows "3/5 habits" uses this. */
export function dayProgress(habits: Habit[], index: LogIndex, date: string): { done: number; total: number } {
  const counted = habits.filter((h) => activeOn(h, index, date));
  return { done: counted.filter((h) => satisfiedOn(h, index, date)).length, total: counted.length };
}

/** Share of the day's habits that are satisfied, 0–100; null when no habit counted that day. */
export function dayScore(habits: Habit[], index: LogIndex, date: string): number | null {
  const { done, total } = dayProgress(habits, index, date);
  return total ? Math.round((done / total) * 100) : null;
}

/**
 * Current run. Daily: days in a row, counting from yesterday when today is
 * not checked yet. Weekly: weeks in a row that met the target, counting from
 * last week when this week has not met it yet.
 */
export function streakOf(h: Habit, index: LogIndex, today: string): { count: number; unit: 'day' | 'week' } {
  const dates = index.get(h.id);
  if (frequencyOf(h) === 'daily') {
    let d = dates?.has(today) ? today : addDays(today, -1);
    let n = 0;
    while (dates?.has(d)) {
      n++;
      d = addDays(d, -1);
    }
    return { count: n, unit: 'day' };
  }
  const target = targetOf(h);
  const weekEnd = (start: string) => addDays(start, 6);
  let start = startOfWeek(today);
  if (weekCount(index, h.id, today) < target) start = addDays(start, -7);
  let n = 0;
  while (weekCount(index, h.id, weekEnd(start)) >= target) {
    n++;
    start = addDays(start, -7);
  }
  return { count: n, unit: 'week' };
}

/** Days checked in a range and the days the habit counted in it (up to `until`). */
export function rateIn(h: Habit, index: LogIndex, from: string, to: string, until: string): { done: number; days: number } {
  const last = to < until ? to : until;
  if (last < from) return { done: 0, days: 0 };
  let done = 0;
  let days = 0;
  for (const d of daysBetween(from, last)) {
    if (!activeOn(h, index, d)) continue;
    days++;
    if (satisfiedOn(h, index, d)) done++;
  }
  return { done, days };
}
