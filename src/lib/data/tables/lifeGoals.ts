// Annual goals, as needed for linking (the Goals module adds the rest).
import { createTableStore, type Item } from '../store';

export type LifeGoal = Item<'life_goals'>;

export const lifeGoalsStore = createTableStore('life_goals', { orderBy: { column: 'created_at' } });

/** Goals a task, project or habit can be linked to: not dropped. */
export function linkableGoals(goals: LifeGoal[]): LifeGoal[] {
  return goals.filter((g) => g.status !== 'dropped');
}
