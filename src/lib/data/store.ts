// One store per table: loaded the first time a screen uses it, kept in
// memory for the session, shared by every component that reads it.
// Writes show at once and are rolled back if saving fails.
import { useEffect, useSyncExternalStore } from 'react';
import type { Insert, Row, TableName } from '@/lib/supabase/types';
import { generateId } from '@/lib/utils';
import { adapterFor, DataError, type DbRow, type ListOptions } from './adapter';
import { getDataSession, onDataSessionChange } from './session';

export type Status = 'idle' | 'loading' | 'ready' | 'error';

export interface TableState<T> {
  status: Status;
  items: T[];
  error: DataError | null;
}

/** A row as the app holds it: user_id is implied by the session. */
export type Item<N extends TableName> = Omit<Row<N>, 'user_id'> & { id: string };
/** What a form passes to add(): no id, no owner. */
export type NewItem<N extends TableName> = Omit<Insert<N>, 'id' | 'user_id'>;
export type Patch<N extends TableName> = Partial<NewItem<N>>;

export interface StoreOptions<N extends TableName> extends ListOptions {
  /** Validates a full row before it is written (zod schema's parse, for example). */
  validate?: (item: Item<N>) => void;
}

export interface PendingRemoval {
  /** Puts the item back. */
  undo(): void;
  /** Deletes it for real. Rolls back and rejects if that fails. */
  commit(): Promise<void>;
}

/** A write that reached the database (used by Google Calendar sync). */
export type WriteEvent<N extends TableName> =
  | { op: 'add'; item: Item<N> }
  | { op: 'update'; item: Item<N>; prev: Item<N>; patch: Patch<N> }
  | { op: 'remove'; prev: Item<N> };

export interface TableStore<N extends TableName> {
  readonly table: N;
  subscribe(fn: () => void): () => void;
  getSnapshot(): TableState<Item<N>>;
  load(): Promise<void>;
  reload(): Promise<void>;
  add(input: NewItem<N>): Promise<Item<N>>;
  update(id: string, patch: Patch<N>): Promise<void>;
  remove(id: string): Promise<void>;
  /** Hides the item now; it is deleted on commit() or restored on undo(). */
  removeLater(id: string): PendingRemoval;
  /** Current item by id, if loaded. */
  get(id: string): Item<N> | undefined;
  /** Called after each successful write. */
  onWrite(fn: (event: WriteEvent<N>) => void): () => void;
}

const EMPTY: TableState<never> = { status: 'idle', items: [], error: null };

function toDataError(e: unknown): DataError {
  return e instanceof DataError ? e : new DataError(e instanceof Error ? e.message : String(e));
}

export function createTableStore<N extends TableName>(table: N, options: StoreOptions<N> = {}): TableStore<N> {
  type T = Item<N>;
  let state: TableState<T> = EMPTY;
  let all: T[] = [];
  const hidden = new Set<string>();
  const listeners = new Set<() => void>();
  const writeListeners = new Set<(event: WriteEvent<N>) => void>();
  const wrote = (event: WriteEvent<N>) => writeListeners.forEach((fn) => fn(event));
  let loading: Promise<void> | null = null;
  let generation = 0;

  const emit = () => listeners.forEach((fn) => fn());
  const set = (next: Partial<TableState<T>>) => {
    state = { ...state, ...next };
    emit();
  };
  const setItems = (items: T[]) => {
    all = items;
    set({ items: items.filter((i) => !hidden.has(i.id)) });
  };
  const session = () => {
    const s = getDataSession();
    if (!s) throw new DataError('No data session yet');
    return s;
  };
  const strip = (row: DbRow) => {
    const { user_id: _owner, ...rest } = row;
    return rest as unknown as T;
  };

  // A new user or mode: forget everything; reload if a screen is open.
  onDataSessionChange(() => {
    generation += 1;
    all = [];
    hidden.clear();
    loading = null;
    state = EMPTY;
    emit();
    if (listeners.size && getDataSession()) void store.load();
  });

  const store: TableStore<N> = {
    table,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot: () => state,

    load() {
      if (state.status === 'ready' || !getDataSession()) return Promise.resolve();
      return loading ?? store.reload();
    },

    reload() {
      const gen = generation;
      set({ status: state.status === 'ready' ? 'ready' : 'loading', error: null });
      loading = adapterFor(session())
        .list(table, options)
        .then((rows) => {
          if (gen !== generation) return;
          setItems(rows.map(strip));
          set({ status: 'ready' });
        })
        .catch((e) => {
          if (gen === generation) set({ status: 'error', error: toDataError(e) });
        })
        .finally(() => {
          if (gen === generation) loading = null;
        });
      return loading;
    },

    async add(input) {
      const now = new Date().toISOString();
      const item = { id: generateId(), created_at: now, updated_at: now, ...input } as unknown as T;
      options.validate?.(item);
      setItems([...all, item]);
      try {
        const saved = await adapterFor(session()).insert(table, item as unknown as DbRow);
        const fresh = strip(saved);
        setItems(all.map((i) => (i.id === fresh.id ? fresh : i)));
        wrote({ op: 'add', item: fresh });
        return fresh;
      } catch (e) {
        setItems(all.filter((i) => i.id !== item.id));
        throw toDataError(e);
      }
    },

    async update(id, patch) {
      const prev = all.find((i) => i.id === id);
      if (!prev) throw new DataError(`Not found: ${table} ${id}`);
      const next = { ...prev, ...patch, updated_at: new Date().toISOString() } as T;
      options.validate?.(next);
      setItems(all.map((i) => (i.id === id ? next : i)));
      try {
        await adapterFor(session()).update(table, id, patch as Record<string, unknown>);
        wrote({ op: 'update', item: next, prev, patch });
      } catch (e) {
        // Roll back only if nothing else changed the row meanwhile.
        setItems(all.map((i) => (i === next ? prev : i)));
        throw toDataError(e);
      }
    },

    async remove(id) {
      const index = all.findIndex((i) => i.id === id);
      if (index < 0) return;
      const prev = all[index];
      setItems(all.filter((i) => i.id !== id));
      try {
        await adapterFor(session()).remove(table, id);
        wrote({ op: 'remove', prev });
      } catch (e) {
        const restored = [...all];
        restored.splice(Math.min(index, restored.length), 0, prev);
        setItems(restored);
        throw toDataError(e);
      }
    },

    get: (id) => all.find((i) => i.id === id),
    onWrite(fn) {
      writeListeners.add(fn);
      return () => writeListeners.delete(fn);
    },

    removeLater(id) {
      hidden.add(id);
      setItems(all);
      let settled = false;
      return {
        undo() {
          if (settled) return;
          settled = true;
          hidden.delete(id);
          setItems(all);
        },
        async commit() {
          if (settled) return;
          settled = true;
          hidden.delete(id);
          await store.remove(id);
        },
      };
    },
  };
  return store;
}

/** Reads a table store, loading it on first use. */
export function useTable<N extends TableName>(store: TableStore<N>): TableState<Item<N>> {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY as TableState<Item<N>>);
  useEffect(() => {
    void store.load();
  }, [store]);
  return snapshot;
}
