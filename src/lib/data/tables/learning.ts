// Learning: study sessions, learning paths (subjects and their modules),
// the weekly schedule, reading notes and the dictionary.
import { createTableStore, type Item } from '../store';
import { tasksStore } from './tasks';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';

export type LearningSession = Item<'learning_sessions'>;
export type Subject = Item<'learning_subjects'>;
export type Module = Item<'learning_modules'>;
export type Schedule = Item<'learning_schedules'>;
export type Word = Item<'dictionary'>;
export type LifeRecord = Item<'life_records'>;

export const learningSessionsStore = createTableStore('learning_sessions', { orderBy: { column: 'date', ascending: false } });
export const subjectsStore = createTableStore('learning_subjects', { orderBy: { column: 'created_at' } });
export const modulesStore = createTableStore('learning_modules', { orderBy: { column: 'order_index' } });
export const scheduleStore = createTableStore('learning_schedules');
export const dictionaryStore = createTableStore('dictionary', { orderBy: { column: 'created_at', ascending: false } });
export const readingStore = createTableStore('life_records', { filter: { kind: 'reading' }, orderBy: { column: 'date', ascending: false } });

const obj = (v: Json | undefined | null): Record<string, Json> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Json>) : {};

// ── Sessions ─────────────────────────────────────────────────

export const SESSION_STATUSES = ['to_learn', 'learning', 'completed'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export const SESSION_STATUS_LABEL: Record<SessionStatus, TranslationKey> = {
  to_learn: 'ln_status_to_learn',
  learning: 'ln_status_learning',
  completed: 'ln_status_completed',
};
export const statusOf = (s: LearningSession): SessionStatus =>
  (SESSION_STATUSES as readonly string[]).includes(s.status ?? '') ? (s.status as SessionStatus) : 'completed';
export const hasCornell = (s: LearningSession) => Boolean(s.notes_cues || s.notes_notes || s.notes_summary);

/** Minutes studied between two dates (inclusive). */
export const minutesBetween = (sessions: LearningSession[], start: string, end: string) =>
  sessions.filter((s) => s.date >= start && s.date <= end).reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);

// ── Paths ────────────────────────────────────────────────────

export function modulesOf(modules: Module[], subjectId: string): Module[] {
  return modules
    .filter((m) => m.subject_id === subjectId)
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0) || a.created_at.localeCompare(b.created_at));
}

/** Moves a module one place up or down by swapping order numbers (renumbering the path first). */
export async function moveModule(list: Module[], index: number, by: -1 | 1) {
  const target = index + by;
  if (target < 0 || target >= list.length) return;
  const order = list.map((m) => m.id);
  [order[index], order[target]] = [order[target], order[index]];
  for (let i = 0; i < order.length; i++) {
    const m = list.find((x) => x.id === order[i])!;
    if (m.order_index !== i) await modulesStore.update(m.id, { order_index: i });
  }
}

// A deleted subject takes its modules with it (the database cascades; the
// local store is cleaned up here).
subjectsStore.onWrite(async (e) => {
  if (e.op !== 'remove') return;
  await modulesStore.load();
  for (const m of modulesStore.getSnapshot().items.filter((x) => x.subject_id === e.prev.id)) {
    await modulesStore.remove(m.id).catch(() => undefined);
  }
});

/** Plain text of a module's HTML, for previews and search. */
export const plainText = (html: string | null | undefined) =>
  (html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// ── Weekly schedule ──────────────────────────────────────────

export const WEEK_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];
/** Day key of a date (Monday first). */
export function dayKeyOf(iso: string): WeekDay {
  const d = new Date(iso + 'T00:00:00').getDay();
  return WEEK_DAYS[(d + 6) % 7];
}

export async function saveSchedule(day: WeekDay, topic: string) {
  await scheduleStore.load();
  const row = scheduleStore.getSnapshot().items[0];
  if (row) await scheduleStore.update(row.id, { [day]: topic || null });
  else await scheduleStore.add({ [day]: topic || null });
}

// ── Reading notes ────────────────────────────────────────────

export const SOURCE_TYPES = ['book', 'article', 'video', 'podcast', 'course'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export const SOURCE_LABEL: Record<SourceType, TranslationKey> = {
  book: 'ln_src_book',
  article: 'ln_src_article',
  video: 'ln_src_video',
  podcast: 'ln_src_podcast',
  course: 'ln_src_course',
};
export const isSourceType = (v: unknown): v is SourceType => (SOURCE_TYPES as readonly unknown[]).includes(v);

export interface ReadingData {
  sourceType?: string;
  author?: string;
  minutes?: number | string;
  keyIdeas?: string;
  quotes?: string;
  apply?: string;
  link?: string;
  /** The minutes were already written as a study session. */
  sessionLogged?: boolean;
  applyTasked?: boolean;
  applyTaskIds?: string[];
}
export const readingData = (r: LifeRecord) => obj(r.data) as ReadingData & Record<string, Json>;
export const lines = (v: unknown) =>
  String(v ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);

/** Turns the "what I will apply" lines into tasks due today, once. */
export async function applyAsTasks(r: LifeRecord, today: string): Promise<number> {
  const d = readingData(r);
  const items = lines(d.apply);
  if (!items.length || d.applyTasked) return 0;
  const ids: string[] = [];
  for (const title of items) ids.push((await tasksStore.add({ title, due: today, status: 'todo', priority: 'Medium' })).id);
  await readingStore.update(r.id, { data: { ...readingData(r), applyTasked: true, applyTaskIds: ids } as unknown as Json });
  return ids.length;
}

// ── Dictionary ───────────────────────────────────────────────

/** Languages offered first; any other name can be typed. */
export const LANGUAGES = ['English', 'Arabic', 'Japanese', 'Korean', 'Mandarin', 'Spanish'] as const;
export const languageOf = (w: Word) => w.language?.trim() || 'English';
export const sameWord = (a: Pick<Word, 'indonesian' | 'translation' | 'language'>, b: Pick<Word, 'indonesian' | 'translation' | 'language'>) =>
  a.indonesian.trim().toLowerCase() === b.indonesian.trim().toLowerCase() &&
  a.translation.trim().toLowerCase() === b.translation.trim().toLowerCase() &&
  (a.language || 'English') === (b.language || 'English');

/** "indonesian = translation" per line, for copying into other tools. */
export const exportWords = (words: Word[]) => words.map((w) => `${w.indonesian} = ${w.translation}`).join('\n');
