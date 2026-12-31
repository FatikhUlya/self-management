// A stand-in for src/lib/supabase/client.ts in tests: the few query calls the
// backup uses, run on PGlite as the signed-in user, so row-level security applies.
let db = null;
let user = null;
export const connect = (database, userId) => { db = database; user = userId; };
export const isSupabaseConfigured = () => true;

const run = async (sql, params = []) => {
  try {
    const rows = await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = '${user}';`);
      return (await tx.query(sql, params)).rows;
    });
    // Like PostgREST: plain JSON, no Date objects.
    return { data: JSON.parse(JSON.stringify(rows.map((r) => r.row ?? r))), error: null };
  } catch (e) {
    return { data: null, error: { message: e.message } };
  }
};

function from(table) {
  const q = { cols: '*', where: '', order: '', limit: '' };
  const api = {
    select(cols) { q.cols = cols; return api; },
    order(col) { q.order = ` ORDER BY ${col}`; return api; },
    range(a, b) { q.limit = ` LIMIT ${b - a + 1} OFFSET ${a}`; return api; },
    eq(col, v) { q.where = ` WHERE ${col} = '${v}'`; return api; },
    then: (ok, bad) => run(`SELECT to_jsonb(x) AS row FROM (SELECT ${q.cols} FROM public.${table}${q.where}${q.order}${q.limit}) x`).then(ok, bad),
    upsert(rows) {
      const cols = Object.keys(rows[0]);
      const set = cols.filter((c) => c !== 'id').map((c) => `${c} = EXCLUDED.${c}`).join(', ');
      return run(`INSERT INTO public.${table} (${cols}) SELECT ${cols} FROM jsonb_populate_recordset(NULL::public.${table}, $1::jsonb) ON CONFLICT (id) DO UPDATE SET ${set}`, [JSON.stringify(rows)]);
    },
  };
  return api;
}
export const supabase = { from, auth: { getUser: async () => ({ data: { user: { id: user } } }) } };
