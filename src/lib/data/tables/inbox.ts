// Inbox notes (table ideas): one kind, "Catatan".
import { createTableStore, type Item } from '../store';

export type Note = Item<'ideas'>;

/** Where a note went when it was turned into something else. */
export interface ConvertedTo {
  table: 'tasks' | 'projects';
  id: string;
}

export function convertedTo(n: Note): ConvertedTo | null {
  const c = n.converted_to as Partial<ConvertedTo> | null;
  return c && (c.table === 'tasks' || c.table === 'projects') && typeof c.id === 'string' ? (c as ConvertedTo) : null;
}

export const notesStore = createTableStore('ideas', {
  orderBy: { column: 'created_at', ascending: false },
  validate: (n) => {
    if (!n.title?.trim()) throw new Error('title required');
  },
});
