// Tests migration 034 (Google Calendar connection kept on the server) in PGlite.
//   node scripts/test-google-connections.mjs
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
for (const u of [A, B]) {
  await db.exec(`INSERT INTO auth.users (id, email) VALUES ('${u}', '${u}@example.test') ON CONFLICT DO NOTHING;
                 INSERT INTO public.users (id, email) VALUES ('${u}', '${u}@example.test') ON CONFLICT DO NOTHING;`);
}
const asUser = async (u, sql, params) => {
  await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${u}', false);`);
  try {
    return { rows: (await db.query(sql, params)).rows };
  } catch (e) {
    return { error: e.message };
  } finally {
    await db.exec('RESET ROLE');
  }
};
const enc = 'v1:' + 'x'.repeat(40);

check('owner can store a connection', !(await asUser(A, `INSERT INTO google_connections (user_id, refresh_token_enc, scope) VALUES ($1, $2, 'calendar.events')`, [A, enc])).error);
check('cannot store for someone else', Boolean((await asUser(A, `INSERT INTO google_connections (user_id, refresh_token_enc) VALUES ($1, $2)`, [B, enc])).error));
check('owner reads own row', (await asUser(A, `SELECT * FROM google_connections`)).rows?.length === 1);
check('others see nothing', (await asUser(B, `SELECT * FROM google_connections`)).rows?.length === 0);
check('others cannot delete it', (await asUser(B, `DELETE FROM google_connections WHERE user_id = $1 RETURNING 1`, [A])).rows?.length === 0);
check('upsert replaces the token', !(await asUser(A, `INSERT INTO google_connections (user_id, refresh_token_enc) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET refresh_token_enc = EXCLUDED.refresh_token_enc`, [A, enc + 'y'])).error);
check('too-short value rejected', Boolean((await asUser(B, `INSERT INTO google_connections (user_id, refresh_token_enc) VALUES ($1, 'short')`, [B])).error));
check('owner can delete', (await asUser(A, `DELETE FROM google_connections WHERE user_id = $1 RETURNING 1`, [A])).rows?.length === 1);
await db.exec(`INSERT INTO google_connections (user_id, refresh_token_enc) VALUES ('${B}', '${enc}')`);
await db.exec(`DELETE FROM public.users WHERE id = '${B}'`);
check('removed with the user', (await db.query(`SELECT count(*)::int AS n FROM google_connections`)).rows[0].n === 0);

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
