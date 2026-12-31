// Global search: what is searched in each kind of item, how it is matched and
// where a result opens. Runs on this device over the tables already loaded.
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';
import { tasksStore } from '@/lib/data/tables/tasks';
import { projectsStore } from '@/lib/data/tables/projects';
import { notesStore } from '@/lib/data/tables/inbox';
import { journalsStore, journalText } from '@/lib/data/tables/journals';
import { lifeGoalsStore } from '@/lib/data/tables/lifeGoals';
import { transactionsStore } from '@/lib/data/tables/money';
import { dictionaryStore, readingStore } from '@/lib/data/tables/learning';
import { applicationsStore, casesStore, meetingsStore, visitsStore } from '@/lib/data/tables/career';
import { decisionsStore, profileItemsStore } from '@/lib/data/tables/self';

/** In the order the groups are shown. */
export const SEARCH_KINDS = [
  'task', 'project', 'note', 'journal', 'goal', 'transaction', 'reading', 'word', 'application', 'worknote', 'decision', 'profile',
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];
export const SEARCH_KIND: Record<SearchKind, { label: TranslationKey; icon: string }> = {
  task: { label: 'mod_tasks', icon: 'checkSquare' },
  project: { label: 'se_projects', icon: 'folder' },
  note: { label: 'se_notes', icon: 'inbox' },
  journal: { label: 'mod_journal', icon: 'journal' },
  goal: { label: 'mod_goals', icon: 'target' },
  transaction: { label: 'se_transactions', icon: 'wallet' },
  reading: { label: 'se_reading', icon: 'bookOpen' },
  word: { label: 'se_words', icon: 'globe' },
  application: { label: 'se_applications', icon: 'briefcase' },
  worknote: { label: 'se_worknotes', icon: 'fileText' },
  decision: { label: 'se_decisions', icon: 'compass' },
  profile: { label: 'se_profile', icon: 'user' },
};

export interface SearchEntry {
  kind: SearchKind;
  id: string;
  /** Empty for a journal day, which is named by its date. */
  title: string;
  /** Everything else that is searched. */
  text: string;
  date: string | null;
  amount?: number;
}

const join = (...parts: unknown[]) => parts.filter((p) => p !== null && p !== undefined && p !== '').join(' · ');

/** The words inside stored JSON: no photos, ids or HTML tags. */
export function wordsIn(v: Json | null | undefined): string {
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') {
    if (v.startsWith('data:') || /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) return '';
    return v.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (Array.isArray(v)) return join(...v.map(wordsIn));
  return v && typeof v === 'object' ? join(...Object.values(v).map((x) => wordsIn(x as Json))) : '';
}

type Row = Record<string, unknown> & { id: string };
const source = <R extends { id: string }>(
  kind: SearchKind,
  store: { subscribe(fn: () => void): () => void; load(): Promise<void>; reload(): Promise<void>; getSnapshot(): { status: string; items: R[] } },
  entry: (row: R) => Omit<SearchEntry, 'kind' | 'id'>,
) => ({ kind, store, entry: entry as unknown as (row: Row) => Omit<SearchEntry, 'kind' | 'id'> });

const day = (ts: string | null | undefined) => (ts ? ts.slice(0, 10) : null);
const record = (r: { title: string | null; date: string | null; data: Json | null }) => ({ title: r.title ?? '', text: wordsIn(r.data), date: r.date });

export const SEARCH_SOURCES = [
  source('task', tasksStore, (x) => ({ title: x.title, text: join(x.description, x.definition_of_done, x.expected_output, x.actual_output), date: x.due })),
  source('project', projectsStore, (x) => ({ title: x.name, text: x.description ?? '', date: null })),
  source('note', notesStore, (x) => ({ title: x.title, text: x.notes ?? '', date: day(x.created_at) })),
  source('journal', journalsStore, (x) => ({ title: '', text: journalText(x), date: x.date })),
  source('goal', lifeGoalsStore, (x) => ({ title: x.title, text: join(x.why, x.success_metric, x.notes), date: null })),
  source('transaction', transactionsStore, (x) => ({ title: x.title, text: join(x.category, x.notes, x.account, x.amount), date: x.date, amount: Number(x.amount) })),
  source('reading', readingStore, record),
  source('word', dictionaryStore, (x) => ({ title: `${x.indonesian} — ${x.translation}`, text: x.language, date: null })),
  source('application', applicationsStore, (x) => ({ title: `${x.role} · ${x.company}`, text: join(x.source, x.next_action, x.notes), date: x.deadline })),
  source('worknote', meetingsStore, record),
  source('worknote', visitsStore, record),
  source('worknote', casesStore, record),
  source('decision', decisionsStore, record),
  source('profile', profileItemsStore, (x) => ({ title: x.title, text: join(x.description, x.evidence), date: null })),
];

/** Lower case, without accents, so "cafe" finds "Café". Keeps the length of the text for plain letters. */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const wordsOf = (query: string) => fold(query).split(/\s+/).filter(Boolean);

/**
 * Entries that hold every word, best first: title starts with the query, all
 * words in the title, then the rest; newest first within each.
 */
export function searchIn(entries: SearchEntry[], query: string): SearchEntry[] {
  const words = wordsOf(query);
  if (words.length === 0) return [];
  const whole = words.join(' ');
  const hits: { e: SearchEntry; rank: number }[] = [];
  for (const e of entries) {
    const title = fold(e.title);
    if (words.every((w) => title.includes(w))) hits.push({ e, rank: title.startsWith(whole) ? 0 : 1 });
    else {
      const all = `${title} ${fold(e.text)}`;
      if (words.every((w) => all.includes(w))) hits.push({ e, rank: 2 });
    }
  }
  return hits.sort((a, b) => a.rank - b.rank || (b.e.date ?? '').localeCompare(a.e.date ?? '')).map((h) => h.e);
}

/** The part of the text around the first word found; empty when only the title matched. */
export function excerpt(text: string, query: string, length = 90): string {
  const plain = text.normalize('NFC');
  const folded = fold(plain);
  const at = wordsOf(query).map((w) => folded.indexOf(w)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
  if (at === undefined) return '';
  const start = Math.max(0, at - 30);
  return `${start > 0 ? '…' : ''}${plain.slice(start, start + length).trim()}${start + length < plain.length ? '…' : ''}`;
}

/** Items with a page of their own; the others open their form in place. */
export function searchHref(e: SearchEntry): string | null {
  switch (e.kind) {
    case 'project': return `/tasks/projects/${e.id}`;
    case 'goal': return `/goals/${e.id}`;
    case 'journal': return `/journal?date=${e.date}`;
    default: return null;
  }
}
