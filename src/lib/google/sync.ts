// Sends Life OS items that have "Show in Google Calendar" on to Google, and
// keeps the Google event in step when the item changes or is deleted.
// When Google cannot be reached the change waits in a queue on this device
// and is sent once connected again. Nothing local is ever removed here.
import type { Item, WriteEvent } from '@/lib/data/store';
import { eventsStore, type CalendarEvent } from '@/lib/data/tables/events';
import { tasksStore, type Task } from '@/lib/data/tables/tasks';
import {
  deleteGoogleEvent, getGoogleStatus, saveGoogleEvent, subscribeGoogleStatus, type OutgoingEvent,
} from './calendar';

type SyncTable = 'next_day_plans' | 'tasks';
interface PendingChange {
  table: SyncTable;
  id: string;
  op: 'save' | 'delete';
  googleId?: string | null;
}

const PENDING_KEY = 'lifeos:gcal:pending';
const listeners = new Set<() => void>();

function readPending(): PendingChange[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(PENDING_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function writePending(list: PendingChange[]) {
  window.localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  listeners.forEach((fn) => fn());
}
function enqueue(change: PendingChange) {
  // The latest change per item wins.
  writePending([...readPending().filter((c) => !(c.table === change.table && c.id === change.id)), change]);
}

export function pendingGoogleCount(): number {
  return typeof window === 'undefined' ? 0 : readPending().length;
}
export function subscribePending(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ── What each kind of item sends ────────────────────────────

const eventSyncable = (e: CalendarEvent) => Boolean(e.google_sync);
const taskSyncable = (t: Task) => Boolean(t.google_sync && t.due && t.start_time && t.status !== 'cancelled');

function eventOut(e: CalendarEvent): OutgoingEvent {
  return { lifeosId: e.id, title: e.title, notes: e.notes, date: e.date, endDate: e.end_date, allDay: Boolean(e.all_day) || !e.start_time, start: e.start_time, end: e.end_time };
}
function taskOut(t: Task): OutgoingEvent {
  // A finished task stays in the calendar, marked done.
  return { lifeosId: t.id, title: `${t.status === 'done' ? '✓ ' : ''}${t.title}`, notes: t.description, date: t.due!, allDay: false, start: t.start_time, end: t.end_time };
}

async function save(table: SyncTable, id: string) {
  const store = table === 'tasks' ? tasksStore : eventsStore;
  const item = store.get(id);
  if (!item) return;
  const out = table === 'tasks' ? taskOut(item as Task) : eventOut(item as CalendarEvent);
  try {
    const googleId = await saveGoogleEvent(out, item.google_event_id);
    if (googleId !== item.google_event_id) await store.update(id, { google_event_id: googleId });
  } catch {
    enqueue({ table, id, op: 'save' });
  }
}

async function remove(table: SyncTable, id: string, googleId: string, clearLocal: boolean) {
  try {
    await deleteGoogleEvent(googleId, id);
    if (clearLocal) {
      const store = table === 'tasks' ? tasksStore : eventsStore;
      if (store.get(id)) await store.update(id, { google_event_id: null });
    }
  } catch {
    enqueue({ table, id, op: 'delete', googleId });
  }
}

function handler<N extends SyncTable>(table: N, syncable: (x: Item<N>) => boolean) {
  return (event: WriteEvent<N>) => {
    if (event.op === 'add') {
      if (syncable(event.item)) void save(table, event.item.id);
      return;
    }
    if (event.op === 'update') {
      // Our own write-back of the Google id: nothing to send.
      const keys = Object.keys(event.patch);
      if (keys.length === 1 && keys[0] === 'google_event_id') return;
      const now = syncable(event.item);
      const before = syncable(event.prev);
      if (now) void save(table, event.item.id);
      else if (before && event.prev.google_event_id) void remove(table, event.item.id, event.prev.google_event_id, true);
      return;
    }
    if (syncable(event.prev) && event.prev.google_event_id) void remove(table, event.prev.id, event.prev.google_event_id, false);
  };
}

/** Sends what waited while Google was unreachable. */
export async function flushGoogleQueue(): Promise<void> {
  if (getGoogleStatus() !== 'connected') return;
  const queue = readPending();
  if (!queue.length) return;
  writePending([]);
  await Promise.all([eventsStore.load(), tasksStore.load()]);
  for (const change of queue) {
    if (change.op === 'save') await save(change.table, change.id);
    else if (change.googleId) await remove(change.table, change.id, change.googleId, true);
  }
}

let started = false;
/** Starts listening to the event and task stores. Safe to call more than once. */
export function startGoogleSync(): () => void {
  if (started) return () => undefined;
  started = true;
  const offs = [
    eventsStore.onWrite(handler('next_day_plans', eventSyncable)),
    tasksStore.onWrite(handler('tasks', taskSyncable)),
    subscribeGoogleStatus(() => void flushGoogleQueue()),
  ];
  void flushGoogleQueue();
  return () => {
    offs.forEach((off) => off());
    started = false;
  };
}
