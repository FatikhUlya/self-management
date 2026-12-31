// Tests migration 035 (schedule of a principle) and its undo, in PGlite.
//   node scripts/test-principles.mjs
import { readFileSync } from 'node:fs';
import { freshDb, applyMigrations, migrationFiles } from './pg-harness.mjs';

let failures = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
  if (!ok) failures += 1;
};

const db = await freshDb();
const rows = async (sql) => (await db.query(sql)).rows;
await applyMigrations(db, migrationFiles((f) => f < '035'));
const U = '00000000-0000-4000-a000-000000000001';
const R = '00000000-0000-4000-a000-000000000002';
await db.exec(`
  INSERT INTO auth.users (id, email) VALUES ('${U}', 'a@example.com') ON CONFLICT DO NOTHING;
  INSERT INTO public.users (id, email) VALUES ('${U}', 'a@example.com') ON CONFLICT DO NOTHING;
  INSERT INTO self_rules (id, user_id, rule_text, section, order_index) VALUES ('${R}', '${U}', 'Contoh', 'Bagian', 3);
  INSERT INTO rule_compliance_logs (user_id, rule_id, date, status, reason) VALUES ('${U}', '${R}', '2026-12-01', 'missed', 'contoh');`);
const rule = () => rows(`SELECT to_jsonb(r) - 'cadence' AS r FROM self_rules r`);
const logs = () => rows(`SELECT to_jsonb(l) AS l FROM rule_compliance_logs l`);
const [ruleBefore, logsBefore] = [await rule(), await logs()];

const run = () => applyMigrations(db, migrationFiles((f) => f.startsWith('035')));
await run();
await run();
eq('principle unchanged', await rule(), ruleBefore);
eq('check-ins unchanged', await logs(), logsBefore);
eq('schedule starts empty', await rows('SELECT cadence FROM self_rules'), [{ cadence: null }]);
for (const c of ['daily', 'weekly', 'monthly', 'yearly', 'reminder']) await db.exec(`UPDATE self_rules SET cadence = '${c}'`);
eq('every schedule is accepted', await rows('SELECT cadence FROM self_rules'), [{ cadence: 'reminder' }]);
eq('another value is refused', await db.exec(`UPDATE self_rules SET cadence = 'hourly'`).then(() => 'saved', () => 'refused'), 'refused');
await run();
eq('running again keeps the choice', await rows('SELECT cadence FROM self_rules'), [{ cadence: 'reminder' }]);

const undo = /ALTER TABLE public\.self_rules DROP COLUMN[^;]*;/.exec(readFileSync('supabase/migrations/035_principle_cadence.sql', 'utf8'))[0];
await db.exec(undo);
// Choosing a schedule above moved updated_at, as any edit does; everything else must be the same.
const content = (list) => list.map(({ r }) => ({ ...r, updated_at: null }));
eq('undo: principle stays', content(await rule()), content(ruleBefore));
eq('undo: check-ins stay', await logs(), logsBefore);
eq('undo: column is gone', await rows(`SELECT 1 FROM information_schema.columns WHERE table_name = 'self_rules' AND column_name = 'cadence'`), []);

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
