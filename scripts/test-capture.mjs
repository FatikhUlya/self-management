// Tests migration 036 (quick capture from the iPhone) and its undo, in PGlite.
//   node scripts/test-capture.mjs
import { readFileSync } from 'node:fs';
import { freshDb, applyMigrations, migrationFiles } from './pg-harness.mjs';

const A = '00000000-0000-4000-a000-00000000000a';
const B = '00000000-0000-4000-a000-00000000000b';
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `\n     ${detail}`}`);
  if (!ok) failures += 1;
};

const db = await freshDb();
// Supabase gives every role access to new tables and functions; do the same, so
// the test sees what the migration has to take back.
await db.exec(`GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;`);
await applyMigrations(db, migrationFiles((f) => f < '036'));
const q = async (sql, params) => (await db.query(sql, params)).rows;
const err = async (sql, params) => {
  try {
    await db.query(sql, params);
    return '';
  } catch (e) {
    return e.message;
  }
};
const as = (user) => db.exec(`SELECT set_config('request.jwt.claim.sub', '${user ?? ''}', false)`);
/** Runs as a real role, so grants and RLS apply. */
const role = async (name, fn) => {
  await db.exec(`SET ROLE ${name}`);
  try {
    return await fn();
  } finally {
    await db.exec('RESET ROLE');
  }
};

for (const u of [A, B]) {
  await db.exec(`INSERT INTO auth.users (id, email) VALUES ('${u}', '${u}@example.test') ON CONFLICT DO NOTHING;
                 INSERT INTO public.users (id, email) VALUES ('${u}', '${u}@example.test') ON CONFLICT DO NOTHING;`);
}
await db.exec(`INSERT INTO habits (user_id, name) VALUES ('${A}', 'Baca'); INSERT INTO ideas (user_id, title) VALUES ('${A}', 'Catatan lama');`);
await as(A);
const habitToken = (await q(`SELECT create_shortcut_token() AS t`))[0].t;

const run = () => applyMigrations(db, migrationFiles((f) => f.startsWith('036')));
await run();
const capture = async (token, text) => (await q(`SELECT capture_note($1, $2) AS r`, [token, text]))[0].r;
const refused = (token, text) => err(`SELECT capture_note($1, $2)`, [token, text]);
const notes = async (user = A) => q(`SELECT title, notes, status, converted_to FROM ideas WHERE user_id = $1 AND title <> 'Catatan lama' ORDER BY created_at, title`, [user]);
const forget = () => db.exec(`UPDATE capture_tokens SET recent = '[]'; DELETE FROM ideas WHERE title <> 'Catatan lama'`);

// Token
await as(null);
check('no token without sign-in', (await err(`SELECT create_capture_token()`)).includes('not_signed_in'));
await as(A);
const t1 = await role('authenticated', async () => (await q(`SELECT create_capture_token() AS t`))[0].t);
const t2 = (await q(`SELECT create_capture_token() AS t`))[0].t;
check('token shape', /^loc_[0-9a-f]{64}$/.test(t1) && t1 !== t2);
const [row] = await q(`SELECT * FROM capture_tokens`);
check('only the hash is stored', row.token_hash.length === 64 && !JSON.stringify(row).includes(t2));
await as(null);
check('wrong token refused', (await refused('loc_' + '0'.repeat(64), 'x')).includes('invalid_token'));
check('short and missing tokens refused', (await refused('abc', 'x')).includes('invalid_token') && (await refused(null, 'x')).includes('invalid_token'));
check('replaced token refused', (await refused(t1, 'x')).includes('invalid_token'));
check('habit token cannot capture', (await refused(habitToken, 'x')).includes('invalid_token'));
check('capture token cannot see or check habits', (await err(`SELECT * FROM shortcut_habits($1, current_date)`, [t2])).includes('invalid_token')
  && (await err(`SELECT * FROM shortcut_toggle_habit($1, gen_random_uuid(), current_date)`, [t2])).includes('invalid_token'));
check('refused requests add nothing', (await notes()).length === 0);

// Notes
check('anon saves a note', (await role('anon', () => capture(t2, '  makan siang 15rb \n'))) === 'saved');
let [n] = await notes();
check('one line becomes the title, waiting in the Inbox', n.title === 'makan siang 15rb' && n.notes === '' && n.status === 'active' && n.converted_to === null, JSON.stringify(n));
check('no transaction or task is made', (await q(`SELECT (SELECT count(*) FROM transactions)::int + (SELECT count(*) FROM tasks)::int AS n`))[0].n === 0);
check('the text is not kept with the token', !JSON.stringify(await q(`SELECT * FROM capture_tokens`)).includes('makan'));
check('last use is recorded', (await q(`SELECT last_used_at FROM capture_tokens`))[0].last_used_at !== null);
await forget();
await capture(t2, 'Ide rumah\r\n\r\natap hijau\r\ndinding bata');
[n] = await notes();
check('more lines go to the notes', n.title === 'Ide rumah' && n.notes === 'atap hijau\ndinding bata', JSON.stringify(n));
await forget();
const long = 'kata '.repeat(100).trim();
await capture(t2, long);
[n] = await notes();
check('a long line gets a short title and stays whole', n.title.length === 200 && n.notes === long);
check('empty text refused', (await refused(t2, ' \n\t ')).includes('empty_text') && (await refused(t2, null)).includes('empty_text'));
await forget();
check('2,000 characters fit, 2,001 do not', (await capture(t2, 'a'.repeat(2000))) === 'saved' && (await refused(t2, 'b'.repeat(2001))).includes('too_long'));
check("B's Inbox untouched", (await notes(B)).length === 0);

// Sent twice
await forget();
check('the same text twice makes one note', (await capture(t2, 'beli lem')) === 'saved' && (await capture(t2, 'beli lem ')) === 'duplicate' && (await notes()).length === 1);
await db.exec(`DELETE FROM ideas WHERE title = 'beli lem'`);
check('also when the note is already gone', (await capture(t2, 'beli lem')) === 'duplicate' && (await notes()).length === 0);
await as(A);
const t3 = (await q(`SELECT create_capture_token() AS t`))[0].t;
await as(null);
check('and after the token was replaced', (await capture(t3, 'beli lem')) === 'duplicate');
const age = (seconds) => db.exec(`UPDATE capture_tokens SET recent = (SELECT jsonb_agg(jsonb_set(e, '{t}', to_jsonb((e->>'t')::numeric - ${seconds}))) FROM jsonb_array_elements(recent) e)`);
await age(601);
check('after 10 minutes it is a new note', (await capture(t3, 'beli lem')) === 'saved');

// Limits
await forget();
for (let i = 0; i < 10; i += 1) await capture(t3, `catatan ${i}`);
check('the 11th note in a minute waits', (await refused(t3, 'catatan 10')).includes('rate_limited') && (await notes()).length === 10);
await age(61);
check('a minute later it works again', (await capture(t3, 'catatan 10')) === 'saved');
await db.exec(`UPDATE capture_tokens SET recent = (SELECT jsonb_agg(jsonb_build_object('h', i::text, 't', extract(epoch FROM now()) - 3600)) FROM generate_series(1, 200) i)`);
check('200 a day at most', (await refused(t3, 'satu lagi')).includes('rate_limited'));
await age(86400);
check('old entries are dropped', (await capture(t3, 'satu lagi')) === 'saved' && (await q(`SELECT jsonb_array_length(recent) AS n FROM capture_tokens`))[0].n === 1);

// Access, as the real roles
check('anon cannot read or change tokens, or make one', (await role('anon', async () =>
  [await err(`SELECT created_at FROM capture_tokens`), await err(`DELETE FROM capture_tokens`), await err(`SELECT create_capture_token()`)])).every((m) => m.includes('permission denied')));
await as(B);
check("B sees and revokes nothing of A's", await role('authenticated', async () =>
  (await q(`SELECT created_at FROM capture_tokens`)).length === 0 && (await q(`DELETE FROM capture_tokens WHERE user_id = $1 RETURNING user_id`, [A])).length === 0));
await as(A);
check('the owner sees the dates, not the hash', await role('authenticated', async () =>
  (await q(`SELECT created_at, last_used_at FROM capture_tokens`)).length === 1 && (await err(`SELECT token_hash FROM capture_tokens`)).includes('permission denied')
  && (await err(`UPDATE capture_tokens SET last_used_at = now()`)).includes('permission denied')));
await run();
check('036 is re-runnable', (await capture(t3, 'sesudah diulang')) === 'saved');
await role('authenticated', () => db.query(`DELETE FROM capture_tokens WHERE user_id = $1`, [A]));
check('revoked token refused', (await refused(t3, 'x')).includes('invalid_token'));

// Undo, exactly as written in the migration
const undo = readFileSync('supabase/migrations/036_quick_capture_token.sql', 'utf8').split('\n').filter((l) => l.startsWith('--   DROP ')).map((l) => l.slice(5)).join('\n');
const before = (await q(`SELECT count(*)::int AS n FROM ideas`))[0].n;
await db.exec(undo);
check('undo removes the table and functions, notes stay', undo.split('\n').length === 3 && (await q(`SELECT to_regclass('capture_tokens') AS t, to_regproc('capture_note') AS f`)).every((r) => !r.t && !r.f)
  && (await q(`SELECT count(*)::int AS n FROM ideas`))[0].n === before);
check('the habit Shortcut still works', (await q(`SELECT name FROM shortcut_habits($1, current_date)`, [habitToken]))[0]?.name === 'Baca');

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
