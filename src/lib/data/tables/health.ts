// Health: workouts. (The Health module adds meals, weight, …)
import { createTableStore, type Item } from '../store';

export type Workout = Item<'workouts'>;
export const workoutsStore = createTableStore('workouts', { orderBy: { column: 'date', ascending: false } });
