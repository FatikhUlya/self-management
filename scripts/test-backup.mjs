// Tests backup and restore (src/lib/backup.ts) on PGlite with row-level
// security on. Synthetic data only.
//   node scripts/test-backup.mjs
import { freshDb, applyMigrations, migrationFiles } from './pg-harness.mjs';
import { useAppSource } from './ts-hooks.mjs';
import { connect } from './stubs-supabase.mjs';

useAppSource({ '@/lib/supabase/client': 'scripts/stubs-supabase.mjs' });
const { BACKUP_TABLES, NOT_IN_BACKUP, BACKUP_SCHEMA_VERSION, createBackup, parseBackup, restoreBackup } = await import('../src/lib/backup.ts');

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `\n     ${detail}`}`);
  if (!ok) failures += 1;
};
const U = '11111111-1111-1111-1111-111111111111';
const HASH = 'hash-that-must-not-leave';
const uid = (n) => `22222222-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function database() {
  const db = await freshDb();
  // Supabase grants every table to the API roles; row-level security does the limiting.
  await db.exec(`GRANT USAGE ON SCHEMA public, auth TO anon, authenticated; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;`);
  await applyMigrations(db, migrationFiles());
  await db.exec(`INSERT INTO auth.users (id, email) VALUES ('${U}', 'a@example.com'); INSERT INTO public.users (id, email) VALUES ('${U}', 'a@example.com') ON CONFLICT DO NOTHING;`);
  return db;
}
const count = async (db, table) => Number((await db.query(`SELECT count(*) AS n FROM public.${table}`)).rows[0].n);

const [a, b] = await Promise.all([database(), database()]);
// Set after the databases start: PGlite takes a `window` for a browser.
const store = new Map([['lifeos:ui:tasks:view', '"all"'], ['sb-session', 'secret'], ['gcal_token', 'secret']]);
globalThis.window = { localStorage: { get length() { return store.size; }, key: (i) => [...store.keys()][i], getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const EVENTS = 1200; // more than one page and more than two restore chunks
await a.exec(`
  INSERT INTO public.financial_accounts (id, user_id, name) VALUES ('${uid(1)}', '${U}', 'Bank A');
  INSERT INTO public.finance_sources (id, user_id, kind, name, token_hash) VALUES ('${uid(2)}', '${U}', 'gmail', 'Gmail', '${HASH}');
  INSERT INTO public.finance_account_links (user_id, account_id, provider) VALUES ('${U}', '${uid(1)}', 'bca');
  INSERT INTO public.finance_rules (user_id, pattern, action, category) VALUES ('${U}', 'kopi', 'category', 'Makanan & Minuman');
  INSERT INTO public.finance_sync_log (user_id, source_id, received) VALUES ('${U}', '${uid(2)}', 3);
  INSERT INTO public.finance_events (id, user_id, source_id, channel, source_event_id, occurred_at, local_date, state, account_id)
    SELECT ('22222222-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid, '${U}', '${uid(2)}', 'email', 'e' || n, now(), current_date, 'review', '${uid(1)}' FROM generate_series(1, ${EVENTS}) n;
  UPDATE public.finance_events SET linked_event_id = ('22222222-0000-4000-9000-' || lpad('${EVENTS}', 12, '0'))::uuid WHERE source_event_id = 'e1';
  INSERT INTO public.transactions (id, user_id, date, title, amount, type, category) VALUES ('${uid(5)}', '${U}', '2026-12-05', 'Internet', 300000, 'expense', 'Tagihan & Utilitas');
  INSERT INTO public.recurring_transactions (id, user_id, type, title, amount, category, account_id, repeat_every, anchor_date, from_date) VALUES ('${uid(6)}', '${U}', 'expense', 'Internet', 300000, 'Tagihan & Utilitas', '${uid(1)}', 'monthly', '2026-12-05', '2026-12-05');
  INSERT INTO public.recurring_entries (user_id, recurring_id, due_date, result, transaction_id) VALUES ('${U}', '${uid(6)}', '2026-12-05', 'recorded', '${uid(5)}');
  INSERT INTO public.shortcut_tokens (user_id, token_hash) VALUES ('${U}', '${HASH}');
`);

// ── Coverage ─────────────────────────────────────────────────────────
const tables = (await a.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)).rows.map((r) => r.tablename);
const missing = tables.filter((t) => ![...BACKUP_TABLES, ...NOT_IN_BACKUP].includes(t));
check('every table is backed up or left out on purpose', missing.length === 0, missing.join(', '));
const fks = (await a.query(`SELECT conrelid::regclass::text AS child, confrelid::regclass::text AS parent FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace AND conrelid <> confrelid`)).rows
  .map((r) => ({ child: r.child.replace('public.', ''), parent: r.parent.replace('public.', '') }))
  .filter((r) => BACKUP_TABLES.includes(r.child) && BACKUP_TABLES.includes(r.parent) && /^(finance|recurring)_/.test(r.child));
check('finance tables come after the tables they point at', fks.length > 0 && fks.every((r) => BACKUP_TABLES.indexOf(r.parent) < BACKUP_TABLES.indexOf(r.child)), JSON.stringify(fks));

// ── Backup ───────────────────────────────────────────────────────────
connect(a, U);
const file = await createBackup();
const text = JSON.stringify(file);
check('no table failed', !file.errors, JSON.stringify(file.errors));
check('all events in the file', file.tables.finance_events?.length === EVENTS);
check('source, link, rule and log in the file', ['finance_sources', 'finance_account_links', 'finance_rules', 'finance_sync_log'].every((t) => file.tables[t]?.length === 1));
check('no token or hash in the file', !/token_hash/.test(text) && !text.includes(HASH) && !text.includes('secret'));
check('token tables not in the file', !('google_connections' in file.tables) && !('shortcut_tokens' in file.tables) && !('capture_tokens' in file.tables));

// ── Restore into an empty account ────────────────────────────────────
connect(b, U);
const done = await restoreBackup(parseBackup(text));
check('restore without failures', Object.keys(done.failed).length === 0, JSON.stringify(done.failed));
check('events, links and rules restored', (await count(b, 'finance_events')) === EVENTS && (await count(b, 'finance_account_links')) === 1 && (await count(b, 'finance_rules')) === 1);
check('link between events restored', (await b.query(`SELECT 1 FROM public.finance_events WHERE source_event_id = 'e1' AND linked_event_id IS NOT NULL`)).rows.length === 1);
check('recurring schedule and its answer restored', (await b.query(`SELECT 1 FROM public.recurring_entries e JOIN public.recurring_transactions r ON r.id = e.recurring_id WHERE r.account_id = '${uid(1)}' AND e.transaction_id = '${uid(5)}'`)).rows.length === 1);
check('sources and log reported as not restorable', done.skipped.join() === 'finance_sources,finance_sync_log' && (await count(b, 'finance_sources')) === 0);

// ── Restore where the source still exists ────────────────────────────
connect(a, U);
const again = await restoreBackup(parseBackup(text));
check('restoring twice changes nothing', Object.keys(again.failed).length === 0 && (await count(a, 'finance_events')) === EVENTS, JSON.stringify(again.failed));
check('events keep their live source; its token still works', (await a.query(`SELECT count(*) AS n FROM public.finance_events e JOIN public.finance_sources s ON s.id = e.source_id WHERE s.token_hash = '${HASH}'`)).rows[0].n == EVENTS);

// ── Old files ────────────────────────────────────────────────────────
const old = parseBackup(JSON.stringify({ app: 'lifeos', schemaVersion: 1, exportedAt: '2026-12-03T00:00:00Z', source: 'supabase', local: {}, tables: { ideas: [{ id: uid(9), user_id: U, title: 'Catatan lama', status: 'active' }] } }));
const restored = await restoreBackup(old);
check('a version 1 file still restores', restored.restored.ideas === 1 && (await count(a, 'ideas')) === 1, JSON.stringify(restored));
let error = '';
try { parseBackup(JSON.stringify({ ...file, schemaVersion: BACKUP_SCHEMA_VERSION + 1 })); } catch (e) { error = e.message; }
check('a newer file is refused', error === 'backup_err_newer', error);

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
