// Tests recurring transactions: migration 037 with its undo (PGlite), and the
// drafts worked out in the app. Synthetic data only.
//   node scripts/test-recurring.mjs
process.env.TZ = 'Asia/Jakarta';
import { readFileSync } from 'node:fs';
import { freshDb, applyMigrations, migrationFiles } from './pg-harness.mjs';
import { useAppSource } from './ts-hooks.mjs';

useAppSource();
const [r, money] = await Promise.all([import('../src/lib/data/tables/recurring.ts'), import('../src/lib/data/tables/money.ts')]);

let failures = 0;
const check = (name, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
  if (!ok) failures += 1;
};
const BILLS = 'Tagihan & Utilitas';
const plan = (x = {}) => ({
  id: 's', type: 'expense', title: 'Internet', amount: 300_000, category: BILLS, account_id: 'a', notes: null, repeat_every: 'monthly',
  anchor_date: '2026-01-31', from_date: x.anchor_date ?? '2026-01-31', status: 'active', ...x,
});
const entry = (due_date, x = {}) => ({ id: `e${due_date}`, recurring_id: 's', due_date, result: 'recorded', transaction_id: null, ...x });
const dues = (s, entries, today, debts = []) => r.dueDrafts([s], entries, debts, today).map((d) => d.due);

// ── Month ends
check('the 31st becomes the last day of a short month and comes back', dues(plan(), [], '2026-05-31'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
check('the 29th and 30th in February', [dues(plan({ anchor_date: '2026-01-29' }), [], '2026-03-01'), dues(plan({ anchor_date: '2026-01-30' }), [], '2026-03-30')],
  [['2026-01-29', '2026-02-28'], ['2026-01-30', '2026-02-28', '2026-03-30']]);
check('a leap year', dues(plan({ anchor_date: '2028-01-31' }), [], '2028-02-29'), ['2028-01-31', '2028-02-29']);
check('29 February every year', dues(plan({ anchor_date: '2024-02-29', repeat_every: 'yearly' }), [], '2028-03-01'), ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
check('weekly and daily', [dues(plan({ anchor_date: '2026-12-28', repeat_every: 'weekly' }), [], '2027-01-12'), dues(plan({ anchor_date: '2026-12-30', repeat_every: 'daily' }), [], '2027-01-01')],
  [['2026-12-28', '2027-01-04', '2027-01-11'], ['2026-12-30', '2026-12-31', '2027-01-01']]);

// ── What is offered
check('nothing before it is due', dues(plan({ anchor_date: '2026-06-10' }), [], '2026-06-09'), []);
check('missed dates are kept together, answered ones are gone', dues(plan(), [entry('2026-02-28'), entry('2026-04-30', { result: 'skipped' })], '2026-04-30'), ['2026-01-31', '2026-03-31']);
check('dates before from_date are not offered', dues(plan({ from_date: '2026-04-01' }), [], '2026-04-30'), ['2026-04-30']);
check('paused and stopped give no drafts', [dues(plan({ status: 'paused' }), [], '2026-04-30'), dues(plan({ status: 'stopped' }), [], '2026-04-30')], [[], []]);
check('next date skips an answered one', r.nextDate(plan(), [entry('2026-02-28')], '2026-02-28'), '2026-03-31');

// ── Already recorded?
const accounts = [{ id: 'a', name: 'BCA' }, { id: 'b', name: 'DANA' }];
const tx = (id, x = {}) => ({ id, type: 'expense', title: 'BIZNET', amount: 300_000, date: '2026-02-26', category: BILLS, account_id: 'a', account: 'BCA', ...x });
const feb = r.dueDrafts([plan({ from_date: '2026-02-01' })], [], [], '2026-02-28');
const match = (txs, events = [], entries = [], drafts = feb) => [...r.findMatches(drafts, entries, txs, events, accounts).values()].map((m) => m.transaction?.id ?? m.event?.id);
check('same account, same amount, within 3 days', match([tx('t')]), ['t']);
check('a close amount too', match([tx('t', { amount: 302_500 })]), ['t']);
check('4 days, another account, another amount or income do not match', match([tx('1', { date: '2026-02-24' }), tx('2', { account_id: 'b' }), tx('3', { amount: 400_000 }), tx('4', { type: 'income' })]), []);
check('a transaction tied to another date is not offered again', match([tx('t')], [], [entry('2026-01-31', { transaction_id: 't' })]), []);
const twoSame = r.dueDrafts([plan({ from_date: '2026-02-01' }), plan({ id: 's2', title: 'Listrik', from_date: '2026-02-01' })], [], [], '2026-02-28');
check('one transaction is offered for one draft only', match([tx('t')], [], [], twoSame), ['t']);
const event = { id: 'ev', state: 'review', amount: 300_000, kind: 'expense', local_date: '2026-02-28', account_id: null, transaction_id: null };
check('an automatic one waiting for a check is pointed out', match([], [event]), ['ev']);
check('a recorded one goes first', match([tx('t', { date: '2026-02-26' })], [event]), ['t']);

// ── Installments
const debt = (x = {}) => ({ id: 'd', name: 'Motor', remaining_amount: 2_000_000, monthly_installment: 500_000, next_due_date: '2026-12-05', ...x });
const motor = plan({ title: 'Cicilan motor', amount: 500_000, anchor_date: '2026-12-05' });
check('an installment gives no second draft', dues(motor, [], '2026-12-31', [debt()]), []);
check('also with another name but the same bill on the same day', r.debtOf(plan({ title: 'FIF', amount: 500_000, anchor_date: '2027-01-06' }), [debt()])?.id, 'd');
check('petrol for the motorbike is not the installment', r.debtOf(plan({ title: 'Bensin motor', amount: 50_000, category: 'Transportasi' }), [debt()]), null);
check('a paid-off debt no longer counts', r.debtOf(motor, [debt({ remaining_amount: 0 })]), null);

// ── Old marked transactions
const marked = (id, title, date, x = {}) => tx(id, { title, date, is_recurring: true, recurring_interval: 'monthly', ...x });
const olds = r.candidates([marked('1', 'Internet Oktober', '2026-10-31'), marked('2', 'internet nov 2026', '2026-11-30', { amount: 310_000 }), marked('3', 'Sewa', '2026-12-01'), tx('4'), marked('5', 'Sewa', '2026-12-01', { recurring_interval: 'none' })], [], [], accounts);
check('grouped when they look the same, latest values', olds.map((c) => [c.latest.id, c.count]), [['3', 1], ['2', 2]]);
check('offered from today on', r.candidateNext(olds[1], '2027-02-10'), '2027-02-28');
check('gone once it has a schedule', r.candidates([marked('1', 'Internet Oktober', '2026-10-31')], [plan()], [], accounts), []);

// ── Balance, budget, and saving both or none
const day = (d) => ({ schedule: plan({ from_date: d }), due: d, key: `s:${d}` });
const balance = () => money.balances([{ ...accounts[0], opening_date: '2026-01-01', opening_balance: 1_000_000 }], money.transactionsStore.getSnapshot().items).total;
let rows = [];
let entries = [];
let entryFails = false;
Object.assign(money.transactionsStore, {
  getSnapshot: () => ({ items: rows, status: 'ready' }), add: async (x) => { const row = { ...x, id: `t${rows.length}` }; rows = [...rows, row]; return row; }, remove: async (id) => { rows = rows.filter((x) => x.id !== id); },
});
Object.assign(r.recurringEntriesStore, {
  getSnapshot: () => ({ items: entries, status: 'ready' }), add: async (x) => { if (entryFails) throw new Error('duplicate key'); const row = { ...x, id: `e${entries.length}` }; entries = [...entries, row]; return row; }, remove: async (id) => { entries = entries.filter((x) => x.id !== id); },
});
check('a draft changes no balance', [r.dueDrafts([plan({ from_date: '2026-02-28' })], entries, [], '2026-02-28').length, balance()], [1, 1_000_000]);
const undo = await r.recordDraft(day('2026-02-28'), accounts);
check('recording it does, once', [balance(), rows[0].date, entries[0].transaction_id, dues(plan({ from_date: '2026-02-28' }), entries, '2026-02-28')], [700_000, '2026-02-28', 't0', []]);
check('the same date cannot be recorded twice', [await r.recordDraft(day('2026-02-28'), accounts).then(() => 'saved', () => 'refused'), rows.length, balance()], ['refused', 1, 700_000]);
await undo();
check('undo puts everything back', [balance(), rows.length, entries.length], [1_000_000, 0, 0]);
entryFails = true;
check('if one of the two fails, neither is kept', [await r.recordDraft(day('2026-02-28'), accounts).then(() => 'saved', () => 'refused'), rows.length], ['refused', 0]);

// ── Migration
const A = '00000000-0000-4000-a000-00000000000a';
const B = '00000000-0000-4000-a000-00000000000b';
const S = '00000000-0000-4000-b000-000000000001';
const db = await freshDb();
await db.exec(`GRANT USAGE ON SCHEMA public, auth TO anon, authenticated; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;`);
await applyMigrations(db, migrationFiles((f) => f < '037'));
await db.exec(`INSERT INTO auth.users (id, email) VALUES ('${A}', 'a@example.test'), ('${B}', 'b@example.test');
  INSERT INTO public.users (id, email) VALUES ('${A}', 'a@example.test'), ('${B}', 'b@example.test') ON CONFLICT DO NOTHING;
  INSERT INTO transactions (user_id, date, title, amount, type, category, is_recurring, recurring_interval) VALUES ('${A}', '2026-12-01', 'Internet', 300000, 'expense', '${BILLS}', true, 'monthly');`);
const q = async (sql) => (await db.query(sql)).rows;
const err = (sql) => db.query(sql).then(() => '', (e) => e.message);
const snapshot = async () => JSON.stringify(await q(`SELECT * FROM transactions`));
const before = await snapshot();
const run = () => applyMigrations(db, migrationFiles((f) => f.startsWith('037')));
await run();
await run();
check('037 runs twice; old transactions unchanged and nothing turned on', [(await snapshot()) === before, (await q(`SELECT * FROM recurring_transactions`)).length], [true, 0]);
const as = (user, role = 'authenticated') => db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '${user}', false); SET ROLE ${role}`);
const addSchedule = (user, id, x = {}) => `INSERT INTO recurring_transactions (id, user_id, type, title, amount, category, repeat_every, anchor_date, from_date) VALUES ('${id}', '${user}', 'expense', 'Internet', ${x.amount ?? 300000}, 'x', '${x.every ?? 'monthly'}', '2026-01-31', '2026-01-31')`;
const addEntry = (user) => `INSERT INTO recurring_entries (user_id, recurring_id, due_date, result) VALUES ('${user}', '${S}', '2026-01-31', 'skipped')`;
await as(A);
check('the owner adds a schedule and one answer per date', [await err(addSchedule(A, S)), await err(addEntry(A)), (await err(addEntry(A))).includes('duplicate key')], ['', '', true]);
check('a wrong amount or repeat is refused', [await err(addSchedule(A, S.replace(/1$/, '2'), { amount: 0 })), await err(addSchedule(A, S.replace(/1$/, '3'), { every: 'none' }))].every((m) => m.includes('check constraint')));
await as(B);
check('someone else sees nothing and cannot add to it', [(await q(`SELECT 1 FROM recurring_transactions`)).length, (await q(`SELECT 1 FROM recurring_entries`)).length, (await err(addEntry(B))).includes('row-level security'), (await err(addSchedule(A, S.replace(/1$/, '4')))).includes('row-level security')], [0, 0, true, true]);
await as('', 'anon');
check('no access without signing in', (await err(`SELECT 1 FROM recurring_transactions`)).includes('permission denied') && (await err(`SELECT 1 FROM recurring_entries`)).includes('permission denied'));
await db.exec('RESET ROLE');
const drop = readFileSync('supabase/migrations/037_recurring_transactions.sql', 'utf8').split('\n').filter((l) => l.startsWith('--   DROP ')).map((l) => l.slice(5)).join('\n');
await db.exec(drop);
check('undo removes both tables, transactions stay', [(await q(`SELECT to_regclass('recurring_transactions') AS a, to_regclass('recurring_entries') AS b`))[0], (await snapshot()) === before], [{ a: null, b: null }, true]);

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
