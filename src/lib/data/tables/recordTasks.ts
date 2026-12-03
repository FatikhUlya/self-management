// Lines of a notebook record ("next steps", "follow-ups") turned into tasks,
// once. The record remembers it: `<key>Tasked` and `<key>TaskIds`, as the
// old app wrote them.
import type { TableStore } from '../store';
import { tasksStore } from './tasks';
import type { Json } from '@/lib/supabase/types';

type RecordRow = { id: string; data: Json };

export const lines = (v: unknown) =>
  String(v ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);

const obj = (v: Json | undefined | null): Record<string, Json> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Json>) : {};

export const isTasked = (r: RecordRow, key: string) => obj(r.data)[`${key}Tasked`] === true;

/** Creates one task per line, due `today`, in the record's project if it has one. Returns how many. */
export async function linesToTasks(store: TableStore<'life_records'>, r: RecordRow, key: string, today: string, projectId?: string | null): Promise<number> {
  const data = obj(r.data);
  const items = lines(data[key]);
  if (!items.length || data[`${key}Tasked`] === true) return 0;
  const ids: string[] = [];
  for (const title of items) {
    ids.push((await tasksStore.add({ title, due: today, status: 'todo', priority: 'Medium', project_id: projectId ?? null })).id);
  }
  await store.update(r.id, { data: { ...data, [`${key}Tasked`]: true, [`${key}TaskIds`]: ids } });
  return ids.length;
}
