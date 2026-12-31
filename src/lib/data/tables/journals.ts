// Daily journal: one entry per day, including the daily evaluation, the
// daily checks (water, prayers) and the energy & stress notes.
import { createTableStore, type Item } from '../store';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';

export type Journal = Item<'journals'>;

export const journalsStore = createTableStore('journals', {
  orderBy: { column: 'date', ascending: false },
  validate: (j) => {
    for (const k of ['mood', 'energy', 'day_score'] as const) {
      const v = j[k];
      if (v !== null && v !== undefined && (!Number.isInteger(v) || v < 1 || v > 5)) throw new Error(`${k} must be 1–5`);
    }
  },
});

export const WATER_GOAL = 8; // glasses of 250 ml
export const PRAYERS = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'] as const;
export type Prayer = (typeof PRAYERS)[number];
export const PRAYER_LABEL: Record<Prayer, TranslationKey> = {
  subuh: 'jr_prayer_subuh',
  dzuhur: 'jr_prayer_dzuhur',
  ashar: 'jr_prayer_ashar',
  maghrib: 'jr_prayer_maghrib',
  isya: 'jr_prayer_isya',
};

export interface DailyChecks {
  water: number;
  prayers: Partial<Record<Prayer, boolean>>;
}
const WELLBEING_KEYS = ['drains', 'stress', 'helpers'] as const;
export type Wellbeing = Partial<Record<(typeof WELLBEING_KEYS)[number], string>>;

const obj = (v: Json | null | undefined): Record<string, Json> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Json>) : {};

/** Water and prayers from `checks`; anything else stored there is kept on write. */
export function checksOf(j: Journal | null | undefined): DailyChecks {
  const c = obj(j?.checks);
  const water = Number(c.water);
  const p = obj(c.prayers);
  const prayers: DailyChecks['prayers'] = {};
  for (const k of PRAYERS) if (p[k] === true) prayers[k] = true;
  return { water: Number.isFinite(water) && water > 0 ? Math.floor(water) : 0, prayers };
}

export function wellbeingOf(j: Journal | null | undefined): Wellbeing {
  const w = obj(j?.wellbeing);
  const out: Wellbeing = {};
  for (const k of WELLBEING_KEYS) if (typeof w[k] === 'string') out[k] = w[k] as string;
  return out;
}

export const journalOn = (items: Journal[], date: string) => items.find((j) => j.date === date) ?? null;

/** Whether the entry holds anything written (not only checks). */
export function hasWriting(j: Journal): boolean {
  const w = wellbeingOf(j);
  return Boolean(
    j.win || j.reflection || j.next_action || j.gratitude_1 || j.gratitude_2 || j.gratitude_3 || j.day_note ||
      j.mood || j.energy || j.day_score || w.drains || w.stress || w.helpers,
  );
}

/** Text of an entry for search and previews. */
export function journalText(j: Journal): string {
  const w = wellbeingOf(j);
  return [j.win, j.reflection, j.gratitude_1, j.gratitude_2, j.gratitude_3, j.next_action, j.day_note, w.drains, w.stress, w.helpers]
    .filter(Boolean)
    .join(' · ');
}

/** Readable lines of the archived data kept from old features (morning check-in, old daily reviews). */
export function legacyLines(j: Journal): { label: string; value: string }[] {
  const skip = new Set(['id', 'user_id', 'created_at', 'updated_at', 'date', 'mit_task_id', 'secondary_task_ids']);
  const out: { label: string; value: string }[] = [];
  const walk = (v: Json, path: string[]) => {
    if (v === null || v === '' || typeof v === 'boolean') return;
    if (typeof v === 'string' || typeof v === 'number') {
      out.push({ label: path.join(' › '), value: String(v) });
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, [...path, String(i + 1)]));
      return;
    }
    for (const [k, x] of Object.entries(v)) if (!skip.has(k)) walk(x as Json, [...path, k.replace(/_/g, ' ')]);
  };
  walk(obj(j.legacy) as Json, []);
  return out;
}

type JournalPatch = Partial<Omit<Journal, 'id' | 'date'>>;
let chain: Promise<unknown> = Promise.resolve();

/**
 * Writes part of a day's entry, creating it when there is none. Writes run
 * one after another so a check-off and a save never create two entries. Pass
 * a function to change what is stored at that moment (two quick taps add up).
 */
export function saveJournal(date: string, change: JournalPatch | ((now: Journal | null) => JournalPatch)): Promise<Journal> {
  const patchFor = (now: Journal | null) => (typeof change === 'function' ? change(now) : change);
  const run = async (): Promise<Journal> => {
    const existing = journalOn(journalsStore.getSnapshot().items, date);
    if (existing) {
      const patch = patchFor(existing);
      await journalsStore.update(existing.id, patch);
      return { ...existing, ...patch };
    }
    try {
      return await journalsStore.add({ date, ...patchFor(null) });
    } catch (e) {
      // Another device may have created the day's entry: load it and update.
      await journalsStore.reload();
      const again = journalOn(journalsStore.getSnapshot().items, date);
      if (!again) throw e;
      const patch = patchFor(again);
      await journalsStore.update(again.id, patch);
      return { ...again, ...patch };
    }
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

/** Changes the day's water or prayers; anything else kept in `checks` stays. */
export const saveChecks = (date: string, change: (now: DailyChecks) => Partial<DailyChecks>) =>
  saveJournal(date, (j) => ({ checks: { ...obj(j?.checks), ...checksOf(j), ...change(checksOf(j)) } as Json }));

/** Adds text to the end of the day's main field ("Apa yang penting hari ini?"). */
export const addToReflection = (date: string, text: string) =>
  saveJournal(date, (j) => ({ reflection: [j?.reflection?.trim(), text.trim()].filter(Boolean).join('\n\n') }));

/** Takes back addToReflection, unless that day was edited since. */
export async function undoReflection(saved: Journal, before: Journal | null): Promise<void> {
  const now = journalsStore.get(saved.id);
  if (!now) return;
  if (now.reflection !== saved.reflection) throw new Error('journal changed');
  const rest = { ...now, reflection: before?.reflection ?? null };
  if (!before && !now.checks && !hasWriting(rest)) await journalsStore.remove(now.id);
  else await journalsStore.update(now.id, { reflection: rest.reflection });
}
