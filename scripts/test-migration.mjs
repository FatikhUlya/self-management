// Tests migrations 028–030 and the restore script on fixture data, in PGlite.
//   node scripts/test-migration.mjs
// Runs 001–027, loads tests/fixtures/legacy-v1.sql, runs 028–030 twice,
// checks that nothing is lost and balances are unchanged, then restores.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshDb, applyMigrations, migrationFiles } from './pg-harness.mjs';

const A = '00000000-0000-4000-a000-000000000001';
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `\n     ${detail}`}`);
  if (!ok) failures += 1;
};
const eq = (name, actual, expected) =>
  check(name, JSON.stringify(actual) === JSON.stringify(expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);

const fail = (e) => {
  console.error(`ERROR: ${e.message}${e.detail ? `
  ${e.detail}` : ''}${e.where ? `
  at ${e.where}` : ''}`);
  process.exit(1);
};
const exec = (sql) => db.exec(sql).catch(fail);

const db = await freshDb();
const q = async (sql, params) => (await db.query(sql, params).catch(fail)).rows;
const one = async (sql, params) => (await q(sql, params))[0];

// LATE=004,007,…: a database that never ran these migrations runs them only
// now, after the others (one real database was missing 004, 007, 019, 020, 021).
const late = (process.env.LATE ?? '').split(',').filter(Boolean);
const isLate = (f) => late.some((n) => f.startsWith(n + '_'));
await applyMigrations(db, migrationFiles((f) => f < '028' && !isLate(f)));
if (late.length) await applyMigrations(db, migrationFiles((f) => f < '028' && isLate(f)));
await exec(readFileSync(join(process.cwd(), 'tests', 'fixtures', 'legacy-v1.sql'), 'utf8'));

// Balance per account name, the way the old app computed it.
const balancesBefore = await q(`
  SELECT a.user_id, lower(a.name) AS name,
         a.opening_balance + coalesce(sum(CASE t.type WHEN 'income' THEN t.amount ELSE -t.amount END), 0) AS balance
    FROM financial_accounts a LEFT JOIN transactions t ON t.user_id = a.user_id AND lower(trim(t.account)) = lower(a.name)
   GROUP BY a.id ORDER BY 1, 2`);
const jagoBefore = await one(`SELECT sum(CASE type WHEN 'income' THEN amount ELSE -amount END) AS b FROM transactions WHERE lower(account) = 'jago'`);
// The old app counted a transaction without an account name in "Tunai".
const tunaiBefore = await one(`SELECT sum(CASE type WHEN 'income' THEN amount ELSE -amount END) AS b FROM transactions WHERE user_id = '${A}' AND trim(account) = ''`);
const totalsBefore = await one(`
  SELECT sum(amount) FILTER (WHERE type = 'income' AND category <> 'Transfer') AS income,
         sum(amount) FILTER (WHERE type = 'expense' AND category <> 'Transfer') AS expense FROM transactions`);

const run = async () => applyMigrations(db, migrationFiles((f) => f >= '028' && f <= '030_z')).catch(fail);
await run();

// ── After the first run ──
const report1 = await q('SELECT * FROM migration_v2_report()');
const tables = (await q(`SELECT tablename FROM pg_tables WHERE schemaname = 'backup_20261202' ORDER BY 1`)).map((r) => r.tablename);

// Nothing lost: every row of the copy is still live, or archived in legacy_rows.
for (const t of tables) {
  const hasId = await one(`SELECT 1 AS x FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = 'id'`, [t]);
  if (!hasId) continue;
  const lost = await q(`
    SELECT b.id FROM backup_20261202.${t} b
     WHERE NOT EXISTS (SELECT 1 FROM public.${t} p WHERE p.id = b.id)
       AND NOT EXISTS (SELECT 1 FROM legacy_rows l WHERE l.table_name = '${t}' AND l.row_id = b.id)`);
  if (lost.length) check(`no rows lost in ${t}`, false, lost.map((r) => r.id).join(', '));
}
check('no rows lost in any table', failures === 0);

// Tasks
eq('task statuses', (await q(`SELECT title, status, priority FROM tasks WHERE user_id = $1 AND legacy->>'from' IS NULL ORDER BY title`, [A])).map((r) => `${r.title}:${r.status}:${r.priority}`), [
  'T blocked:todo:Low', 'T cancelled:cancelled:Medium', 'T completed:done:Medium', 'T inbox:todo:High',
  'T planned:todo:Medium', 'T progress:doing:High', 'T today:todo:Low',
]);
eq('old status kept in legacy', (await one(`SELECT legacy FROM tasks WHERE title = 'T inbox'`)).legacy, { status: 'inbox', priority: 'P1' });
eq('agenda tasks became tasks', (await q(`SELECT title, status, due::text, start_time::text FROM tasks WHERE legacy->>'from' = 'next_day_plans' ORDER BY title`)).map((r) => `${r.title}:${r.status}:${r.due}:${r.start_time}`), [
  'Agenda selesai:done:2026-12-01:07:00:00', 'Agenda tugas:todo:2026-12-02:09:00:00',
]);
eq('agenda rows kept and linked', (await one(`SELECT count(*)::int AS n FROM next_day_plans WHERE kind = 'task' AND migrated_task_id IS NOT NULL`)).n, 2);
eq('google origin', (await q(`SELECT title, google_origin FROM next_day_plans WHERE kind = 'event' ORDER BY title`)).map((r) => `${r.title}:${r.google_origin}`), ['Acara Life OS:lifeos', 'Rapat Google:google']);

// Goals
eq('annual goals created', (await q(`SELECT title, category, status, needs_review FROM life_goals ORDER BY title`)).map((r) => `${r.title}:${r.category}:${r.status}:${r.needs_review}`), [
  'Kuasai SQL:career:active:true', 'Mulai tepat waktu:learning:active:true', 'Naik jabatan:career:active:true',
  'Rutin ibadah:spiritual:achieved:true', 'Tanpa induk:lifestyle:dropped:true',
]);
eq('key results became year targets', (await q(`SELECT title, period_type, period_start::text, done, target_value::text, current_value::text FROM goal_targets WHERE period_type = 'year' ORDER BY sort_order`)).map((r) => Object.values(r).join(':')), [
  'Selesaikan sertifikasi:year:2026-01-01:true:1:1', 'Pimpin proyek:year:2026-01-01:false:3:',
]);
eq('milestones became targets', (await q(`SELECT title, done FROM goal_targets WHERE period_type = 'none' ORDER BY sort_order`)).map((r) => `${r.title}:${r.done}`), ['Seminggu tepat waktu:true', 'Sebulan tepat waktu:false']);
eq('growth goal domain kept', (await one(`SELECT self_domain_key FROM life_goals WHERE title = 'Mulai tepat waktu'`)).self_domain_key, 'discipline');
eq('project follows its goal', (await one(`SELECT g.title FROM projects p JOIN life_goals g ON g.id = p.life_goal_id`)).title, 'Naik jabatan');
eq('tasks follow goal and objective', (await q(`SELECT t.title, g.title AS goal FROM tasks t JOIN life_goals g ON g.id = t.life_goal_id ORDER BY 1`)).map((r) => `${r.title}>${r.goal}`), ['T inbox>Naik jabatan', 'T planned>Kuasai SQL']);

// Journal
const j30 = await one(`SELECT win, day_score, day_note, checks, wellbeing, legacy ? 'daily_plan' AS has_plan FROM journals WHERE date = '2026-11-30'`);
eq('evening review merged into existing journal', [j30.win, j30.day_score, j30.day_note, j30.has_plan], ['Selesai laporan', 4, 'Olahraga pagi', true]);
eq('daily checks and stress moved', [j30.checks, j30.wellbeing], [{ water: 6, prayers: { subuh: true } }, { stress: 3 }]);
const j28 = await one(`SELECT win, day_score, day_note, mood, energy FROM journals WHERE date = '2026-11-28'`);
eq('created entry has no made-up mood or energy', [j28.mood, j28.energy], [null, null]);
eq('daily review became journal', [j28.win, j28.day_score, j28.day_note], ['Menang kecil', 4, 'Pelajaran: Tidur cukup\n\nFokus besok: Besok olahraga']);
eq('morning-only check-in kept', (await one(`SELECT legacy->'daily_plan'->'morning_checkin'->>'intention' AS i FROM journals WHERE date = '2026-11-29'`)).i, 'Santai');

// Reviews
eq('periods filled', (await q(`SELECT period, period_start::text, period_end::text FROM reviews WHERE period <> 'daily' ORDER BY period_start`)).map((r) => Object.values(r).join(':')), [
  'quarterly:2026-10-01:2026-12-31', 'monthly:2026-11-01:2026-11-30', 'weekly:2026-11-23:2026-11-29',
]);
eq('notebook review merged without overwriting', (await one(`SELECT answers FROM reviews WHERE period = 'monthly'`)).answers, { stop: 'Begadang', wins: 'Bulan oke', lessons: 'Hemat' });
eq('notebook quarter review', (await one(`SELECT score, answers FROM reviews WHERE period = 'quarterly'`)), { score: 8, answers: { focus: 'Kesehatan' } });

// Rules
eq('one check-in per rule per day, latest kept', (await q(`SELECT date::text, status FROM rule_compliance_logs ORDER BY date`)).map((r) => `${r.date}:${r.status}`), ['2026-11-29:followed', '2026-11-30:followed']);
eq('duplicates archived', (await one(`SELECT count(*)::int AS n FROM legacy_rows WHERE table_name = 'rule_compliance_logs'`)).n, 2);

// Money
const balancesAfter = await q(`
  SELECT a.user_id, lower(a.name) AS name,
         a.opening_balance
         + coalesce((SELECT sum(amount) FROM transactions WHERE account_id = a.id AND type = 'income'), 0)
         - coalesce((SELECT sum(amount) FROM transactions WHERE account_id = a.id AND type IN ('expense', 'transfer')), 0)
         + coalesce((SELECT sum(amount) FROM transactions WHERE to_account_id = a.id AND type = 'transfer'), 0) AS balance
    FROM financial_accounts a ORDER BY 1, 2`);
eq('balances unchanged', balancesAfter, [...balancesBefore, { user_id: A, name: 'jago', balance: jagoBefore.b }, { user_id: A, name: 'tunai', balance: tunaiBefore.b }].sort((x, y) => (x.user_id + x.name).localeCompare(y.user_id + y.name)));
eq('no account name → Tunai account', (await one(`SELECT a.name FROM transactions t JOIN financial_accounts a ON a.id = t.account_id WHERE t.id = '1c000000-0000-4000-a000-000000000013'`)).name, 'Tunai');
eq('missing account created archived', (await q(`SELECT name, archived_at IS NOT NULL AS archived FROM financial_accounts WHERE lower(name) = 'jago'`)), [{ name: 'jago', archived: true }]);
eq('transfers merged', (await q(`SELECT title, amount::int, legacy->>'title' AS old FROM transactions WHERE type = 'transfer' ORDER BY title, id`)).map((r) => `${r.title}:${r.amount}:${r.old}`), [
  'Tabung:100000:Transfer ke Jago: Tabung', 'Tarik tunai:200000:Transfer ke Dompet: Tarik tunai', 'Tarik tunai:200000:Transfer ke Dompet: Tarik tunai',
]);
eq('unpaired half left as it was', (await one(`SELECT type, category FROM transactions WHERE id = '1c000000-0000-4000-a000-000000000012'`)), { type: 'income', category: 'Transfer' });
const totalsAfter = await one(`
  SELECT sum(amount) FILTER (WHERE type = 'income' AND category <> 'Transfer') AS income,
         sum(amount) FILTER (WHERE type = 'expense' AND category <> 'Transfer') AS expense FROM transactions`);
eq('income and expense totals unchanged (transfers excluded)', totalsAfter, totalsBefore);
eq('categories renamed', (await q(`SELECT category FROM transactions WHERE id IN ('1c000000-0000-4000-a000-000000000001','1c000000-0000-4000-a000-000000000003','1c000000-0000-4000-a000-000000000011','1c000000-0000-4000-a000-000000000014') ORDER BY id`)).map((r) => r.category), ['Gaji', 'Belanja & Kebutuhan', 'Investasi', 'Pendidikan']);
eq('budgets renamed unless taken', (await q(`SELECT category, limit_amount::int FROM budgets ORDER BY limit_amount`)).map((r) => `${r.category}:${r.limit_amount}`), ['Pendidikan:200000', 'Belanja & Hiburan:500000', 'Belanja & Kebutuhan:700000']);
eq('savings linked to account', (await one(`SELECT a.name FROM financial_goals g JOIN financial_accounts a ON a.id = g.account_id`)).name, 'BCA');
await q(`INSERT INTO life_records (id, user_id, kind, title, data) VALUES ('1d000000-0000-4000-a000-0000000000f1', $1, 'workout_program', 'Push A', '{"exercises":["Bench"]}')`, [A]);
eq('workout programs can be saved', (await one(`SELECT count(*)::int AS n FROM life_records WHERE kind = 'workout_program'`)).n, 1);
await q(`DELETE FROM life_records WHERE kind = 'workout_program'`);
eq('schema version', (await q(`SELECT DISTINCT schema_version FROM users`)).map((r) => r.schema_version), [2]);

// ── Second run changes nothing ──
const snapshot = async () => {
  const out = {};
  for (const t of [...tables, 'legacy_rows', 'legacy_id_map']) {
    out[t] = (await one(`SELECT md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM (SELECT to_jsonb(r) - 'updated_at' - 'created_at' AS x FROM public.${t} r) s`)).h;
  }
  return out;
};
const before2 = await snapshot();
await run();
const after2 = await snapshot();
const changed = Object.keys(before2).filter((t) => before2[t] !== after2[t]);
eq('second run changes nothing', changed, []);
eq('report identical after second run', await q('SELECT * FROM migration_v2_report()'), report1);
eq('runs recorded', (await q(`SELECT id, runs FROM app_migrations ORDER BY id`)).map((r) => `${r.id}:${r.runs}`), ['029_schema_v2:2', '030_migrate_data_v2:2']);

// ── Restore brings back the copy exactly ──
await exec(readFileSync(join(process.cwd(), 'supabase', 'restore', 'restore_20261202.sql'), 'utf8'));
const differs = [];
for (const t of tables) {
  const cols = (await q(`SELECT string_agg(format('%I', column_name), ', ' ORDER BY ordinal_position) AS c FROM information_schema.columns WHERE table_schema = 'backup_20261202' AND table_name = $1`, [t]))[0].c;
  const d = await one(`SELECT (SELECT count(*) FROM (SELECT ${cols} FROM backup_20261202.${t} EXCEPT ALL SELECT ${cols} FROM public.${t}) a)
                            + (SELECT count(*) FROM (SELECT ${cols} FROM public.${t} EXCEPT ALL SELECT ${cols} FROM backup_20261202.${t}) b) AS n`);
  if (Number(d.n)) differs.push(`${t} (${d.n})`);
}
eq('restore matches the copy', differs, []);
await run();
eq('030 runs again after restore', (await one(`SELECT count(*)::int AS n FROM transactions WHERE type = 'transfer'`)).n, 3);

await db.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
