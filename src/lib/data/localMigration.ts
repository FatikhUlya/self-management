'use client';

// One-time moves of data the old app kept only in this browser. Before the
// first move on a device, every old key is copied to `lifeos:backup:<time>`
// (downloadable from Settings), so nothing can be lost. Each step runs once
// per account and device, and never overwrites data already in the account.
import { getDataSession } from './session';
import { profileStore, COMPASS_FIELDS, type Compass } from './tables/lifeGoals';
import { dictionaryStore, sameWord } from './tables/learning';
import { profileItemsStore, FOCUS_AREA_DOMAIN, obj } from './tables/self';
import type { Json } from '@/lib/supabase/types';

const OLD_KEY = /^(lifeos[_-]|draft_|personal_traits_evaluation$|dismissed_gcal_ids$|gcal_)/;
export const LOCAL_BACKUP_PREFIX = 'lifeos:backup:';

interface Step {
  id: string;
  /** Whether this browser holds anything for the step. */
  pending: () => boolean;
  run: () => Promise<void>;
}

/** A value saved by the old useLocalStorageState (JSON) or as plain text. */
function readOld(key: string): string {
  const raw = window.localStorage.getItem(key);
  if (raw === null) return '';
  try {
    const v = JSON.parse(raw);
    return typeof v === 'string' ? v.trim() : '';
  } catch {
    return raw.trim();
  }
}

const STEPS: Step[] = [
  {
    // Vision and mission typed on the old Goals page before they were saved to the account.
    id: 'compass-v1',
    pending: () => Boolean(readOld('lifeos_vision') || readOld('lifeos_mission')),
    async run() {
      await profileStore.load();
      const rec = profileStore.getSnapshot().items[0];
      const data = (rec?.data && typeof rec.data === 'object' && !Array.isArray(rec.data) ? rec.data : {}) as Compass;
      const patch: Compass = {};
      const vision = readOld('lifeos_vision');
      const mission = readOld('lifeos_mission');
      if (vision && !data.vision) patch.vision = vision;
      if (mission && !data.mission) patch.mission = mission;
      if (!Object.keys(patch).length) return;
      const next = { ...data, ...patch } as Json;
      if (rec) await profileStore.update(rec.id, { data: next });
      else await profileStore.add({ kind: 'profile', date: null, title: '', data: next });
    },
  },
  {
    // Words the old app kept only in this browser when the dictionary table was missing.
    id: 'dictionary-v1',
    pending: () => oldWords().length > 0,
    async run() {
      await dictionaryStore.load();
      for (const w of oldWords()) {
        const have = dictionaryStore.getSnapshot().items;
        if (have.some((x) => x.id === w.id || sameWord(x, w))) continue;
        await dictionaryStore.add(w);
      }
    },
  },
  {
    // The old Mirror "traits" tab kept its list only in this browser.
    id: 'traits-v1',
    pending: () => oldTraits().length > 0,
    async run() {
      await profileItemsStore.load();
      for (const tr of oldTraits()) {
        const have = profileItemsStore.getSnapshot().items;
        if (have.some((x) => obj(x.legacy).traitId === tr.id || (x.kind === 'trait' && x.title.trim().toLowerCase() === tr.name.toLowerCase()))) continue;
        await profileItemsStore.add({
          kind: 'trait',
          title: tr.name,
          description: tr.targetGoal || null,
          domain_key: FOCUS_AREA_DOMAIN[tr.focusArea] ?? null,
          legacy: { source: 'personal_traits_evaluation', traitId: tr.id, focusArea: tr.focusArea, rating: tr.rating, targetGoal: tr.targetGoal },
        });
      }
    },
  },
];

/** Entries of the old `personal_traits_evaluation` key that have a name. */
function oldTraits(): { id: string; focusArea: string; name: string; rating: '+' | '-' | null; targetGoal: string }[] {
  try {
    const list = JSON.parse(window.localStorage.getItem('personal_traits_evaluation') ?? '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter((x) => x && typeof x.name === 'string' && x.name.trim())
      .map((x) => ({
        id: String(x.id ?? ''),
        focusArea: typeof x.focusArea === 'string' ? x.focusArea : '',
        name: x.name.trim(),
        rating: x.rating === '+' || x.rating === '-' ? x.rating : null,
        targetGoal: typeof x.targetGoal === 'string' ? x.targetGoal.trim() : '',
      }));
  } catch {
    return [];
  }
}

const UUID =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Entries of the old `lifeos_dictionary` key that have both words. */
function oldWords(): { id?: string; indonesian: string; translation: string; language: string }[] {
  try {
    const list = JSON.parse(window.localStorage.getItem('lifeos_dictionary') ?? '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter((w) => w && typeof w.indonesian === 'string' && typeof w.translation === 'string' && w.indonesian.trim() && w.translation.trim())
      .map((w) => ({
        ...(typeof w.id === 'string' && UUID.test(w.id) ? { id: w.id } : {}),
        indonesian: w.indonesian.trim(),
        translation: w.translation.trim(),
        language: typeof w.language === 'string' && w.language.trim() ? w.language.trim() : 'English',
      }));
  } catch {
    return [];
  }
}

const doneKey = (userId: string) => `lifeos:local-migrated:${userId}`;

function readDone(userId: string): Record<string, true> {
  try {
    return JSON.parse(window.localStorage.getItem(doneKey(userId)) ?? '{}');
  } catch {
    return {};
  }
}

/** Copies every old key once per device, before anything is moved. */
export function backupOldKeys(): string | null {
  const existing = Object.keys(window.localStorage).find((k) => k.startsWith(LOCAL_BACKUP_PREFIX));
  if (existing) return existing;
  const snapshot: Record<string, string> = {};
  for (const k of Object.keys(window.localStorage)) if (OLD_KEY.test(k)) snapshot[k] = window.localStorage.getItem(k) ?? '';
  if (!Object.keys(snapshot).length) return null;
  const key = LOCAL_BACKUP_PREFIX + new Date().toISOString();
  window.localStorage.setItem(key, JSON.stringify(snapshot));
  return key;
}

let running: Promise<void> | null = null;

/** Runs the steps not yet done for the signed-in account. Failures are retried next time. */
export function runLocalMigrations(): Promise<void> {
  running ??= (async () => {
    const session = getDataSession();
    if (!session) return;
    const done = readDone(session.userId);
    const todo = STEPS.filter((s) => !done[s.id]);
    if (!todo.length) return;
    if (todo.some((s) => s.pending())) backupOldKeys();
    for (const step of todo) {
      try {
        if (step.pending()) await step.run();
        done[step.id] = true;
        window.localStorage.setItem(doneKey(session.userId), JSON.stringify(done));
      } catch {
        // Left undone; tried again on the next start.
      }
    }
  })().finally(() => {
    running = null;
  });
  return running;
}
