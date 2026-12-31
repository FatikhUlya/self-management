// Inbox notes (table ideas): one kind, "Catatan".
import { createTableStore, type Item } from '../store';

export type Note = Item<'ideas'>;

export const CONVERTED_TABLES = ['tasks', 'projects', 'transactions', 'debts', 'journals', 'self_profile_items', 'ideas'] as const;
export type ConvertedTable = (typeof CONVERTED_TABLES)[number];

/** Where a note went when it was processed. "ideas" is the note itself, kept as a note. */
export interface ConvertedTo {
  table: ConvertedTable;
  id: string;
  /** The journal day, to open it again. */
  date?: string;
}

export function convertedTo(n: Note): ConvertedTo | null {
  const c = n.converted_to as Partial<ConvertedTo> | null;
  return c && (CONVERTED_TABLES as readonly unknown[]).includes(c.table) && typeof c.id === 'string' ? (c as ConvertedTo) : null;
}

/** Waiting, kept as a note, or archived. The database only knows active and archived; a kept note is archived and points to itself. */
export type NoteView = 'active' | 'kept' | 'archived';
export const noteView = (n: Note): NoteView =>
  n.status !== 'archived' ? 'active' : convertedTo(n)?.table === 'ideas' ? 'kept' : 'archived';

/** The page that shows what a note became. */
export function convertedHref(c: ConvertedTo): string | null {
  switch (c.table) {
    case 'tasks': return '/tasks';
    case 'projects': return `/tasks/projects/${c.id}`;
    case 'transactions': return '/finance/transactions';
    case 'debts': return '/finance/accounts';
    case 'journals': return c.date ? `/journal?date=${c.date}` : '/journal/archive';
    case 'self_profile_items': return '/self';
    default: return null;
  }
}

/** An amount written in a note, in rupiah: "50rb", "1,5 juta", "Rp50.000". Only clear ones; null otherwise. */
export function amountIn(text: string): number | null {
  const short = /(?:^|[\s(])(?:rp\.?\s*)?(\d+(?:[.,]\d{1,2})?)\s*(rb|ribu|k|jt|juta)(?=$|[\s.,;)])/i.exec(text);
  if (short) return Math.round(Number(short[1].replace(',', '.')) * (/^(jt|juta)$/i.test(short[2]) ? 1_000_000 : 1_000));
  const full = /(?:rp\.?\s*(\d{1,3}(?:\.\d{3})+|\d+)|(?:^|\s)(\d{1,3}(?:\.\d{3})+))(?=$|[\s,;)]|\.(?:\s|$))/i.exec(text);
  return full ? Number((full[1] ?? full[2]).replace(/\./g, '')) || null : null;
}

export const notesStore = createTableStore('ideas', {
  orderBy: { column: 'created_at', ascending: false },
  validate: (n) => {
    if (!n.title?.trim()) throw new Error('title required');
  },
});
