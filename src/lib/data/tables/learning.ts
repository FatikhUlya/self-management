// Learning: study sessions. (The Learning module adds paths, reading, …)
import { createTableStore, type Item } from '../store';

export type LearningSession = Item<'learning_sessions'>;
export const learningSessionsStore = createTableStore('learning_sessions', { orderBy: { column: 'date', ascending: false } });
