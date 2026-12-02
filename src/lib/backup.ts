// Full backup and restore of the signed-in user's data.
//
// Backup: every table the user can read (RLS limits rows to their own),
// fetched in pages, plus the app's localStorage keys (auth tokens excluded).
// Restore: merge by id (upsert). Nothing is ever deleted by a restore.

import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';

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
] as const;

export const BACKUP_SCHEMA_VERSION = 1;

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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let query = (supabase as any).from(table).select('*').order('id').range(from, from + PAGE - 1);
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

export function rememberBackupTime(): void {
  window.localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
}

/** Parses and checks a backup file. Throws an Error with a user-facing (Indonesian) message. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('File bukan JSON yang valid.');
  }
  const f = raw as Partial<BackupFile>;
  if (!f || typeof f !== 'object' || f.app !== 'lifeos' || typeof f.schemaVersion !== 'number') {
    throw new Error('File ini bukan cadangan Life OS.');
  }
  if (f.schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new Error('Cadangan ini dibuat oleh versi app yang lebih baru. Perbarui app dulu.');
  }
  const tables = f.tables ?? {};
  if (typeof tables !== 'object' || Array.isArray(tables)) throw new Error('Isi tabel di file rusak.');
  for (const [name, rows] of Object.entries(tables)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(name)) throw new Error(`Tabel tidak dikenal: ${name}.`);
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object' || typeof (r as Row).id !== 'string')) {
      throw new Error(`Baris di tabel ${name} rusak.`);
    }
  }
  const local = f.local ?? {};
  if (typeof local !== 'object' || Object.values(local).some((v) => typeof v !== 'string')) {
    throw new Error('Data lokal di file rusak.');
  }
  return { ...(f as BackupFile), tables: tables as Record<string, Row[]>, local: local as Record<string, string> };
}

export interface RestoreSummary {
  restored: Record<string, number>;
  failed: Record<string, string>;
  localKeys: number;
}

const CHUNK = 500;

/** Merges a backup into the current data: upsert by id, table by table. Deletes nothing. */
export async function restoreBackup(file: BackupFile): Promise<RestoreSummary> {
  const summary: RestoreSummary = { restored: {}, failed: {}, localKeys: 0 };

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
    if (table === 'users') rows = rows.filter((r) => r.id === userId);
    let done = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any).from(table).upsert(rows.slice(i, i + CHUNK), { onConflict: 'id' });
      if (error) {
        summary.failed[table] = error.message;
        break;
      }
      done += Math.min(CHUNK, rows.length - i);
    }
    summary.restored[table] = done;
  }
  return summary;
}

export function countRows(file: BackupFile): number {
  return Object.values(file.tables).reduce((n, rows) => n + rows.length, 0);
}
