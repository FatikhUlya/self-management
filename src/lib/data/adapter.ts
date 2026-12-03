// Two ways to store rows, same interface: Supabase when signed in, the
// browser's localStorage in local (demo/development) mode.
import { supabase } from '@/lib/supabase/client';
import type { TableName } from '@/lib/supabase/types';
import type { DataSession } from './session';

export type DbRow = Record<string, unknown> & { id: string };
export type Filter = Record<string, string | number | boolean | null>;

export interface ListOptions {
  filter?: Filter;
  orderBy?: { column: string; ascending?: boolean };
}

export interface Adapter {
  list(table: TableName, opts?: ListOptions): Promise<DbRow[]>;
  insert(table: TableName, row: DbRow): Promise<DbRow>;
  update(table: TableName, id: string, patch: Record<string, unknown>): Promise<void>;
  remove(table: TableName, id: string): Promise<void>;
}

/** A failed read or write, with a message fit for the error toast's details. */
export class DataError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = 'DataError';
  }
}

const PAGE = 1000;
const CHILD_TABLES = new Set<TableName>(['workout_exercises', 'workout_sets', 'self_assessment_domains', 'feedback_responses', 'feedback_response_domains']);

// supabase-js's generic table typing does not survive a table name that is
// a union; rows are typed by the stores instead.
const from = (table: TableName) => (supabase as any).from(table);

function fail(error: { message: string; code?: string } | null): void {
  if (error) throw new DataError(error.message, error.code);
}

export function supabaseAdapter(userId: string): Adapter {
  // `users` is keyed by id; most tables by user_id. Child rows (workout
  // exercises and sets, assessment domains, feedback responses) have no
  // owner column: row-level security reaches them through their parent.
  const own = (table: TableName) => (table === 'users' ? 'id' : CHILD_TABLES.has(table) ? null : 'user_id');
  return {
    async list(table, opts = {}) {
      const rows: DbRow[] = [];
      for (let start = 0; ; start += PAGE) {
        let q = from(table).select('*');
        const owner = own(table);
        if (owner) q = q.eq(owner, userId);
        for (const [col, val] of Object.entries(opts.filter ?? {})) q = val === null ? q.is(col, null) : q.eq(col, val);
        q = q.order(opts.orderBy?.column ?? 'id', { ascending: opts.orderBy?.ascending ?? true });
        if (opts.orderBy) q = q.order('id', { ascending: true });
        const { data, error } = await q.range(start, start + PAGE - 1);
        fail(error);
        rows.push(...((data ?? []) as DbRow[]));
        if (!data || data.length < PAGE) return rows;
      }
    },
    async insert(table, row) {
      const owner = own(table);
      const { data, error } = await from(table).insert(owner ? { ...row, [owner]: userId } : row).select('*').single();
      fail(error);
      return data as DbRow;
    },
    async update(table, id, patch) {
      const { error } = await from(table).update(patch).eq('id', id);
      fail(error);
    },
    async remove(table, id) {
      const { error } = await from(table).delete().eq('id', id);
      fail(error);
    },
  };
}

const localKey = (table: TableName) => `lifeos:local:${table}`;

function readLocal(table: TableName): DbRow[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(localKey(table)) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(table: TableName, rows: DbRow[]) {
  window.localStorage.setItem(localKey(table), JSON.stringify(rows));
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return a < b ? -1 : 1;
}

export const localAdapter: Adapter = {
  async list(table, opts = {}) {
    const rows = readLocal(table).filter((r) =>
      Object.entries(opts.filter ?? {}).every(([col, val]) => (r[col] ?? null) === val),
    );
    const col = opts.orderBy?.column;
    if (col) {
      const dir = opts.orderBy?.ascending === false ? -1 : 1;
      rows.sort((a, b) => dir * compare(a[col], b[col]));
    }
    return rows;
  },
  async insert(table, row) {
    const now = new Date().toISOString();
    const stored = { created_at: now, updated_at: now, ...row };
    writeLocal(table, [...readLocal(table), stored]);
    return stored;
  },
  async update(table, id, patch) {
    const now = new Date().toISOString();
    writeLocal(table, readLocal(table).map((r) => (r.id === id ? { ...r, ...patch, updated_at: now } : r)));
  },
  async remove(table, id) {
    writeLocal(table, readLocal(table).filter((r) => r.id !== id));
  },
};

export function adapterFor(session: DataSession): Adapter {
  return session.mode === 'remote' ? supabaseAdapter(session.userId) : localAdapter;
}
