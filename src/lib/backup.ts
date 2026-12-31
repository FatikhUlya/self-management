// Full backup and restore of the signed-in user's data.
//
// Backup: every table with the user's data (RLS limits rows to their own),
// fetched in pages, plus the app's localStorage keys (auth tokens excluded).
// Restore: merge by id (upsert). Nothing is ever deleted by a restore.
// scripts/test-backup.mjs fails when a new table is in neither list below.

import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { diffDays, toISODate } from '@/lib/date';

/** Tables in foreign-key order: parents before children, so a restore can upsert in this order. */
export const BACKUP_TABLES = [
  'users',
  'goals',
  'objectives',
  'projects',
  'tasks',
  'life_goals',
  'goal_targets',
  'habits',
  'habit_logs',
  'ideas',
  'journals',
  'next_day_plans',
  'daily_plans',
  'focus_sessions',
  'sleep_logs',
  'self_rules',
  'self_profile_items',
  'rule_compliance_logs',
  'reviews',
  'life_records',
  'learning_subjects',
  'learning_modules',
  'learning_sessions',
  'learning_schedules',
  'dictionary',
  'health_profiles',
  'weight_logs',
  'meals',
  'workouts',
  'workout_exercises',
  'workout_sets',
  'work_applications',
  'financial_accounts',
  'transactions',
  'financial_goals',
  'budgets',
  'debts',
  'assets',
  'wishlist_items',
  'self_assessment_snapshots',
  'self_assessment_domains',
  'feedback_requests',
  'feedback_responses',
  'feedback_response_domains',
  'growth_goals',
  'growth_goal_milestones',
  'finance_sources',
  'finance_account_links',
  'finance_rules',
  'finance_events',
  'finance_sync_log',
  'recurring_transactions',
  'recurring_entries',
] as const;

/** Left out on purpose; Settings says so. Sign-in tokens, and the read-only archive of the v2 migration. */
export const NOT_IN_BACKUP = ['google_connections', 'shortcut_tokens', 'capture_tokens', 'app_migrations', 'legacy_id_map', 'legacy_rows'] as const;

/** Tables read column by column, because one column must never leave the database (finance_sources.token_hash). */
const BACKUP_COLUMNS: Record<string, string> = {
  finance_sources: 'id,user_id,kind,name,last_seen_at,last_error,last_error_at,created_at,updated_at',
};

/** Written only by the database's own functions (migration 032): a file can hold them, a restore cannot add them. */
const READ_ONLY_TABLES: readonly string[] = ['finance_sources', 'finance_sync_log'];

/** 2: automatic finance recording added. 3: recurring transactions added. Older files can still be restored. */
export const BACKUP_SCHEMA_VERSION = 3;

type Row = Record<string, unknown> & { id?: unknown };

export interface BackupFile {
  app: 'lifeos';
  schemaVersion: number;
  exportedAt: string;
  source: 'supabase' | 'local';
  tables: Record<string, Row[]>;
  local: Record<string, string>;
  /** Tables that could not be read, with the error message. */
  errors?: Record<string, string>;
}

const PAGE = 1000;

/** localStorage keys never copied into a backup file: sign-in and Google tokens. */
function isSecretKey(key: string): boolean {
  return key.startsWith('sb-') || /token|auth/i.test(key);
}

function readLocalStorage(): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof window === 'undefined') return out;
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key || isSecretKey(key)) continue;
    const value = window.localStorage.getItem(key);
    if (value !== null) out[key] = value;
  }
  return out;
}

async function fetchAll(table: string, userId: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    // Tables are dynamic here; the typed client only knows the generated subset.
    let query = (supabase as any).from(table).select(BACKUP_COLUMNS[table] ?? '*').order('id').range(from, from + PAGE - 1);
    if (table === 'users') query = query.eq('id', userId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) return rows;
  }
}

export async function createBackup(): Promise<BackupFile> {
  const file: BackupFile = {
    app: 'lifeos',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    source: 'local',
    tables: {},
    local: readLocalStorage(),
  };
  if (!isSupabaseConfigured()) return file;

  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return file;

  file.source = 'supabase';
  const errors: Record<string, string> = {};
  for (const table of BACKUP_TABLES) {
    try {
      file.tables[table] = await fetchAll(table, userId);
    } catch (e) {
      errors[table] = e instanceof Error ? e.message : String(e);
    }
  }
  if (Object.keys(errors).length) file.errors = errors;
  return file;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function backupFileName(date = new Date()): string {
  const d = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  return `lifeos-backup-${d}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}

export function downloadBackup(file: BackupFile, name = backupFileName()): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const LAST_BACKUP_KEY = 'lifeos:last-backup-at';

/** A backup older than this gets a reminder. */
const REMIND_DAYS = 30;
/** Days since the last backup from this device; null when there was none. */
export const backupAge = (last: string | null, today: string): number | null =>
  last && !Number.isNaN(Date.parse(last)) ? diffDays(toISODate(new Date(last)), today) : null;
export const backupDue = (last: string | null, today: string): boolean => (backupAge(last, today) ?? Infinity) > REMIND_DAYS;

export function rememberBackupTime(): void {
  window.localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
}

/** Parses and checks a backup file. Throws an Error whose message is an i18n key, optionally followed by ':' and a table name. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('backup_err_json');
  }
  const f = raw as Partial<BackupFile>;
  if (!f || typeof f !== 'object' || f.app !== 'lifeos' || typeof f.schemaVersion !== 'number') {
    throw new Error('backup_err_not_lifeos');
  }
  if (f.schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new Error('backup_err_newer');
  }
  const tables = f.tables ?? {};
  if (typeof tables !== 'object' || Array.isArray(tables)) throw new Error('backup_err_tables');
  for (const [name, rows] of Object.entries(tables)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(name)) throw new Error(`backup_err_unknown_table:${name}`);
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object' || typeof (r as Row).id !== 'string')) {
      throw new Error(`backup_err_rows:${name}`);
    }
  }
  const local = f.local ?? {};
  if (typeof local !== 'object' || Object.values(local).some((v) => typeof v !== 'string')) {
    throw new Error('backup_err_local');
  }
  return { ...(f as BackupFile), tables: tables as Record<string, Row[]>, local: local as Record<string, string> };
}

export interface RestoreSummary {
  restored: Record<string, number>;
  failed: Record<string, string>;
  /** Tables in the file that cannot be written back (READ_ONLY_TABLES). */
  skipped: string[];
  localKeys: number;
}

const CHUNK = 500;

/**
 * Events point at a source that may no longer exist (it cannot be restored),
 * and at each other. The first pass writes them without a link to a later
 * event; `linked` writes those links once every event is there.
 */
async function eventsForRestore(rows: Row[], userId: string): Promise<{ rows: Row[]; linked: Row[] }> {
  const sources = new Set((await fetchAll('finance_sources', userId)).map((s) => s.id));
  const all = rows.map((r) => (r.source_id && !sources.has(r.source_id) ? { ...r, source_id: null } : r));
  const linked = all.filter((r) => r.linked_event_id);
  return { rows: all.map((r) => (r.linked_event_id ? { ...r, linked_event_id: null } : r)), linked };
}

/** Merges a backup into the current data: upsert by id, table by table. Deletes nothing. */
export async function restoreBackup(file: BackupFile): Promise<RestoreSummary> {
  const summary: RestoreSummary = { restored: {}, failed: {}, skipped: [], localKeys: 0 };

  for (const [key, value] of Object.entries(file.local)) {
    if (isSecretKey(key)) continue;
    window.localStorage.setItem(key, value);
    summary.localKeys++;
  }

  if (!isSupabaseConfigured()) return summary;
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return summary;

  for (const table of BACKUP_TABLES) {
    let rows = file.tables[table];
    if (!rows?.length) continue;
    if (READ_ONLY_TABLES.includes(table)) {
      summary.skipped.push(table);
      continue;
    }
    if (table === 'users') rows = rows.filter((r) => r.id === userId);
    let linked: Row[] = [];
    if (table === 'finance_events') {
      try {
        ({ rows, linked } = await eventsForRestore(rows, userId));
      } catch (e) {
        summary.failed[table] = e instanceof Error ? e.message : String(e);
        continue;
      }
    }
    let done = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { error } = await (supabase as any).from(table).upsert(rows.slice(i, i + CHUNK), { onConflict: 'id' });
      if (error) {
        summary.failed[table] = error.message;
        break;
      }
      done += Math.min(CHUNK, rows.length - i);
    }
    for (let i = 0; i < linked.length && !summary.failed[table]; i += CHUNK) {
      const { error } = await (supabase as any).from(table).upsert(linked.slice(i, i + CHUNK), { onConflict: 'id' });
      if (error) summary.failed[table] = error.message;
    }
    summary.restored[table] = done;
  }
  return summary;
}

export function countRows(file: BackupFile): number {
  return Object.values(file.tables).reduce((n, rows) => n + rows.length, 0);
}
