// Tests migration 031 (iPhone Shortcut for habits) in PGlite.
//   node scripts/test-shortcut.mjs
import { freshDb, applyMigrations, migrationFiles } from './pg-harness.mjs';

const A = '00000000-0000-4000-a000-00000000000a';
const B = '00000000-0000-4000-a000-00000000000b';
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `\n     ${detail}`}`);
  if (!ok) failures += 1;
};

const db = await freshDb();
await applyMigrations(db, migrationFiles());
const q = async (sql, params) => (await db.query(sql, params)).rows;
const err = async (sql, params) => {
  try {
    await db.query(sql, params);
    return null;
  } catch (e) {
    return e.message;
  }
};
const as = async (user) => db.exec(`SELECT set_config('request.jwt.claim.sub', '${user ?? ''}', false)`);

for (const u of [A, B]) {
  await db.exec(`INSERT INTO auth.users (id, email) VALUES ('${u}', '${u}@example.test') ON CONFLICT DO NOTHING;
                 INSERT INTO public.users (id, email) VALUES ('${u}', '${u}@example.test') ON CONFLICT DO NOTHING;`);
}
const [h1, h2, h3, hb] = ['01', '02', '03', '0b'].map((n) => `00000000-0000-4000-b000-0000000000${n}`);
await db.exec(`
  INSERT INTO habits (id, user_id, name, sort_order) VALUES
    ('${h1}', '${A}', 'Minum air', 2), ('${h2}', '${A}', 'Baca', 1), ('${h3}', '${A}', 'Lama', 3), ('${hb}', '${B}', 'Punya B', 1);
  UPDATE habits SET archived_at = now() WHERE id = '${h3}';
  INSERT INTO habit_logs (user_id, habit_id, date) VALUES ('${A}', '${h2}', current_date);
`);
const logsBefore = (await q(`SELECT count(*)::int AS n FROM habit_logs`))[0].n;

await as(null);
check('no token without sign-in', (await err(`SELECT create_shortcut_token()`))?.includes('not_signed_in'));
await as(A);
const t1 = (await q(`SELECT create_shortcut_token() AS t`))[0].t;
const t2 = (await q(`SELECT create_shortcut_token() AS t`))[0].t;
check('token shape', /^los_[0-9a-f]{64}$/.test(t2), t2);
const rows = await q(`SELECT * FROM shortcut_tokens`);
check('one row per user, hash only', rows.length === 1 && rows[0].token_hash !== t2 && rows[0].token_hash.length === 64);
check('new token replaces the old one', (await err(`SELECT * FROM shortcut_habits($1, current_date)`, [t1]))?.includes('invalid_token'));

await as(null);
const list = await q(`SELECT * FROM shortcut_habits($1, current_date)`, [t2]);
check('lists own active habits in order', JSON.stringify(list.map((r) => [r.name, r.done])) === JSON.stringify([['Baca', true], ['Minum air', false]]), JSON.stringify(list));
check('last_used_at set', (await q(`SELECT last_used_at FROM shortcut_tokens`))[0].last_used_at !== null);

const on = await q(`SELECT * FROM shortcut_toggle_habit($1, $2, current_date)`, [t2, h1]);
check('toggle checks a habit', on[0].name === 'Minum air' && on[0].done === true);
check('log written for the owner', (await q(`SELECT user_id FROM habit_logs WHERE habit_id = $1 AND date = current_date`, [h1]))[0]?.user_id === A);
const off = await q(`SELECT * FROM shortcut_toggle_habit($1, $2, current_date)`, [t2, h1]);
check('toggle again clears it', off[0].done === false && (await q(`SELECT count(*)::int AS n FROM habit_logs`))[0].n === logsBefore);

check('wrong token', (await err(`SELECT * FROM shortcut_habits($1, current_date)`, ['los_' + '0'.repeat(64)]))?.includes('invalid_token'));
check('short token', (await err(`SELECT * FROM shortcut_habits($1, current_date)`, ['abc']))?.includes('invalid_token'));
check('date too far', (await err(`SELECT * FROM shortcut_habits($1, current_date + 5)`, [t2]))?.includes('invalid_date'));
check("someone else's habit", (await err(`SELECT * FROM shortcut_toggle_habit($1, $2, current_date)`, [t2, hb]))?.includes('unknown_habit'));
check('archived habit', (await err(`SELECT * FROM shortcut_toggle_habit($1, $2, current_date)`, [t2, h3]))?.includes('unknown_habit'));
check("B's data untouched", (await q(`SELECT count(*)::int AS n FROM habit_logs WHERE user_id = $1`, [B]))[0].n === 0);

// Grants: anon may call only the two Shortcut functions.
const can = async (role, fn) => (await q(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok`, [role, fn]))[0].ok;
check('anon can list and toggle', (await can('anon', 'shortcut_habits(text, date)')) && (await can('anon', 'shortcut_toggle_habit(text, uuid, date)')));
check('anon cannot make tokens or resolve owners', !(await can('anon', 'create_shortcut_token()')) && !(await can('anon', 'shortcut_owner(text, date)')));
check('RLS on shortcut_tokens', (await q(`SELECT relrowsecurity AS on FROM pg_class WHERE relname = 'shortcut_tokens'`))[0].on === true);

// Runs twice without error.
await applyMigrations(db, migrationFiles((f) => f.startsWith('031_')));
check('031 is re-runnable', (await q(`SELECT count(*)::int AS n FROM shortcut_tokens`))[0].n === 1);

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
