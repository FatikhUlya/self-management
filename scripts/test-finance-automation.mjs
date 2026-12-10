import fs from 'node:fs';
// Tests automatic transaction recording: the parser (src/lib/finance-automation/parse.ts)
// and the engine in migration 032 (PGlite, Postgres in memory). Synthetic data only.
//   node scripts/test-finance-automation.mjs
import { freshDb, applyMigrations, migrationFiles } from './pg-harness.mjs';
import { parseMessage, toDecimal, mask, isSensitive } from '../src/lib/finance-automation/parse.ts';

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `\n     ${detail}`}`);
  if (!ok) failures += 1;
};

// ── Parser ───────────────────────────────────────────────────────────
console.log('— parser');
for (const [input, want] of [
  ['100.000', '100000.00'], ['1.250.000,00', '1250000.00'], ['1,250,000.00', '1250000.00'], ['50.000,5', '50000.50'],
  ['25000', '25000.00'], ['12,50', '12.50'], ['1.000.000', '1000000.00'], ['10.00.0', null], ['', null],
]) check(`toDecimal(${JSON.stringify(input)})`, toDecimal(input) === want, `got ${toDecimal(input)}`);

check('mask account number', mask('ke rekening 1234567890 a.n. X') === 'ke rekening ••••7890 a.n. X', mask('ke rekening 1234567890 a.n. X'));
check('mask phone and email', !/0812345678|budi@/.test(mask('hub 081234567890 atau budi@mail.com')), mask('hub 081234567890 atau budi@mail.com'));
check('OTP is sensitive', isSensitive('Kode OTP kamu 123456. Jangan berikan ke siapa pun'));
check('PIN is sensitive', isSensitive('Masukkan PIN untuk melanjutkan'));
check('payment is not sensitive', !isSensitive('Pembayaran Rp45.000 ke Kopi Senja berhasil'));

const now = new Date('2026-12-10T03:00:00Z');
const p = (raw) => parseMessage(raw, { now, timeZone: 'Asia/Jakarta' });

let r = p({ channel: 'notification', app: 'DANA', title: 'Pembayaran berhasil', text: 'Pembayaran Rp45.000 ke Kopi Senja berhasil' });
check('generic: payment', r.event?.kind === 'expense' && r.event.amount === '45000.00' && r.event.provider === 'dana', JSON.stringify(r));
check('generic: merchant', r.event?.merchant === 'Kopi Senja', r.event?.merchant);
check('generic: never auto (≤ 0.6)', r.event?.confidence <= 0.6, String(r.event?.confidence));
check('generic: local date in Jakarta', r.event?.local_date === '2026-12-10');

r = p({ channel: 'notification', app: 'DANA', text: 'Top up Rp100.000 berhasil. Saldo DANA kamu sekarang Rp350.000' });
check('top-up into an e-wallet is topup_in', r.event?.kind === 'topup_in' && r.event.amount === '100000.00', JSON.stringify(r.event));
check('reported balance', r.event?.reported_balance === '350000.00', r.event?.reported_balance);

r = p({ channel: 'email', sender: 'Notifikasi <notif@example.bca.co.id>', title: 'Transfer', text: 'Transfer ke rekening 9876543210 sebesar Rp 250.000,00 berhasil. Biaya admin Rp 2.500. No. Ref: ABC123456' });
check('transfer out with fee and reference', r.event?.kind === 'transfer_out' && r.event.amount === '250000.00' && r.event.fee === '2500.00' && r.event.reference === 'ABC123456' && r.event.provider === 'bca', JSON.stringify(r.event));
check('account number masked in excerpt', !r.event?.excerpt.includes('9876543210') && r.event?.excerpt.includes('••••3210'));

r = p({ channel: 'notification', app: 'SeaBank', text: 'Dana masuk Rp1.500.000 dari PT Maju ke rekening ****1234' });
check('incoming money', r.event?.kind === 'income' && r.event.account_hint === '1234', JSON.stringify(r.event));

check('amount is never an account hint', p({ channel: 'notification', app: 'BCA', text: 'Debit rekening Rp 100.000 di Indomaret' }).event?.account_hint == null);
check('failed payment', p({ channel: 'notification', app: 'ShopeePay', text: 'Pembayaran Rp20.000 gagal' }).event?.status === 'failed');
check('pending', p({ channel: 'notification', app: 'Jago', text: 'Transfer Rp50.000 sedang diproses' }).event?.status === 'pending');
check('refund', p({ channel: 'notification', app: 'ShopeePay', text: 'Refund Rp30.000 telah masuk ke ShopeePay' }).event?.kind === 'refund');
check('cashback', p({ channel: 'notification', app: 'DANA', text: 'Cashback Rp5.000 masuk ke saldo' }).event?.kind === 'cashback');
check('interest', p({ channel: 'notification', app: 'Jago', text: 'Bunga tabungan Rp12.345 diterima' }).event?.kind === 'interest');
check('category from merchant', p({ channel: 'notification', app: 'DANA', text: 'Pembayaran Rp30.000 di Indomaret berhasil' }).event?.suggested_category === 'Belanja & Kebutuhan');
check('OTP dropped', p({ channel: 'notification', app: 'BCA', text: 'Kode OTP 123456 untuk transaksi Rp100.000. Jangan berikan' }).skip === 'sensitive');
check('chat app dropped', p({ channel: 'notification', app: 'WhatsApp', text: 'Transfer Rp100.000 ya' }).skip === 'chat_app');
check('promo dropped', p({ channel: 'notification', app: 'DANA', text: 'Promo! Dapatkan cashback hingga Rp50.000' }).skip === 'promo');
check('non-transaction dropped', p({ channel: 'notification', app: 'Jago', text: 'Selamat pagi, cek fitur baru kami' }).skip === 'not_transaction');
check('unknown format goes to review, not dropped', p({ channel: 'email', sender: 'x@jago.com', text: 'Rp 75.000 · 10/12 · QRIS' }).event?.amount === '75000.00');
check('future time ignored', p({ channel: 'notification', app: 'DANA', text: 'Pembayaran Rp1.000 berhasil', time: '2030-01-01T00:00:00Z' }).event?.occurred_at === now.toISOString());


// ── Provider parsers from real (anonymized) samples ──────────────────
const fixture = (name) => fs.readFileSync(new URL(`./finance-fixtures/${name}`, import.meta.url), 'utf8');
const BCA_MAIL = fixture('bca-email-pocket-topup.txt');
const BTN_MAIL = fixture('btn-email-qr-payment.txt');
r = p({ channel: 'email', id: 'm1', sender: 'BCA <bca@bca.co.id>', title: 'Top Up Pocket', text: BCA_MAIL });
check('bca pocket: parser bca-email@1', r.event?.parser === 'bca-email@1', JSON.stringify(r));
check('bca pocket: out of the main account', r.event?.kind === 'transfer_out' && r.event.amount === '5000.00' && r.event.account_hint === '0123' && r.event.status === 'success', JSON.stringify(r.event));
check('bca pocket: reference kept', r.event?.reference === '00000000000000000000000000000001');
check('bca pocket: other side is the pocket', r.pair?.kind === 'transfer_in' && r.pair.account_hint === 'dana darurat' && r.pair.amount === '5000.00' && r.pair.reference === r.event.reference, JSON.stringify(r.pair));
check('bca pocket: confident enough to record', r.event?.confidence >= 0.8);
check('excerpt drops the greeting name', !/NAMA/.test(r.event?.excerpt ?? 'NAMA'), r.event?.excerpt);
r = p({ channel: 'email', id: 'm1b', sender: 'BCA <bca@bca.co.id>', title: 'Top Up Pocket', text: BCA_MAIL + '\nBCA never asks for your PIN, password or OTP.' });
check('security footer does not drop a bank email', r.event?.parser === 'bca-email@1' && !/PIN/.test(r.event.excerpt), JSON.stringify(r).slice(0, 200));
r = p({ channel: 'email', id: 'm2', sender: 'BTN <balebybtn@btn.co.id>', title: 'Notifikasi Transaksi', text: BTN_MAIL });
check('btn qr: parser btn-email@1', r.event?.parser === 'btn-email@1', JSON.stringify(r));
check('btn qr: expense 396.000 to Archeikh Studio', r.event?.kind === 'expense' && r.event.amount === '396000.00' && r.event.merchant === 'Archeikh Studio' && r.event.status === 'success', JSON.stringify(r.event));
check('btn qr: reference', r.event?.reference === 'REF000000001', r.event?.reference);
check('btn qr: recorded without a look', r.event?.confidence >= 0.8 && !r.pair);
r = p({ channel: 'email', id: 'm3', sender: 'Someone <x@example.com>', text: BTN_MAIL });
check('unknown sender with bank text: never auto', r.event?.provider === 'btn' && r.event.confidence <= 0.7, JSON.stringify(r.event));
r = p({ channel: 'email', id: 'm3b', sender: 'BTN <x@example.com>', text: BTN_MAIL });
check('look-alike display name: never auto', r.event?.provider === 'btn' && r.event.confidence <= 0.7, JSON.stringify(r.event));
r = p({ channel: 'email', id: 'm3c', sender: 'BCA <promo@bca.co.id>', text: BCA_MAIL });
check('other address of the bank: reviewed', r.event?.parser === 'bca-email@1' && r.event.confidence <= 0.7, JSON.stringify(r.event));
r = p({ channel: 'email', id: 'm3d', sender: 'bca@bca.co.id', text: BCA_MAIL });
check('bare verified address is trusted', r.event?.confidence >= 0.8, JSON.stringify(r.event));
r = p({ channel: 'email', id: 'm4', sender: 'BCA <bca@bca.co.id>', text: BCA_MAIL.replace('Top Up Pocket Successful', 'Transfer Successful').replace('Pocket Transaction', 'Transfer to BCA Account') });
check('bca: unseen transaction type is read but reviewed', r.event?.parser === 'bca-email@1' && r.event.confidence < 0.8 && r.event.amount === '5000.00', JSON.stringify(r.event));
const JAGO_SEND = fixture('jago-email-send-qris.txt');
const JAGO_DEBIT = fixture('jago-email-debit-card.txt');
r = p({ channel: 'email', id: 'j1', sender: 'Jago <noreply@jago.com>', title: 'Transaksi', text: JAGO_SEND });
check('jago qris: parser jago-email-send@1', r.event?.parser === 'jago-email-send@1', JSON.stringify(r));
check('jago qris: spending 30.000 at SPBU 4450223', r.event?.kind === 'expense' && r.event.amount === '30000.00' && r.event.merchant === 'SPBU 4450223' && r.event.status === 'success', JSON.stringify(r.event));
check('jago qris: account from the last digits of Dari', r.event?.account_hint === '7890', r.event?.account_hint);
check('jago qris: fuel is transport', r.event?.suggested_category === 'Transportasi', r.event?.suggested_category);
check('jago qris: recorded without a look', r.event?.confidence >= 0.8 && !r.pair);
check('jago: excerpt drops the greeting name', !/NAMA/.test(r.event?.excerpt ?? 'NAMA'));
r = p({ channel: 'email', id: 'j2', sender: 'Jago <noreply@jago.com>', text: JAGO_SEND.replace(/Nama Acquirer BNI\r?\n|Lokasi Merchant KOTA\r?\n|ID Terminal 05000005(?:\r?\n)?/g, '').replace('SPBU 4450223', 'TEMAN') });
check('jago send without acquirer: money sent, may be an own transfer', r.event?.kind === 'transfer_out' && r.event.merchant === 'TEMAN', JSON.stringify(r.event));
r = p({ channel: 'email', id: 'j3', sender: 'Jago <noreply@jago.com>', text: JAGO_SEND.replace('Berhasil', 'Gagal') });
check('jago send failed', r.event?.status === 'failed');
r = p({ channel: 'email', id: 'j4', sender: 'Jago <noreply@jago.com>', title: 'Transaksi Kartu Debit', text: JAGO_DEBIT });
check('jago debit: spending 4.500', r.event?.parser === 'jago-email-debit@1' && r.event.kind === 'expense' && r.event.amount === '4500.00' && r.event.confidence >= 0.8, JSON.stringify(r.event));
r = p({ channel: 'email', id: 'j5', sender: 'Jago <promo@jago.com>', text: JAGO_DEBIT });
check('jago from another address: reviewed', r.event?.provider === 'jago' && r.event.confidence <= 0.7, JSON.stringify(r.event));
const notif = (name) => { const [title, ...rest] = fixture(name).trim().split(/\r?\n/); return { title, text: rest.join('\n') }; };
r = p({ channel: 'notification', app: 'myBCA', ...notif('bca-notif-financial-diary.txt') });
check('mybca notif: spending 1.000, no fake merchant', r.event?.parser === 'bca-notif@1' && r.event.provider === 'bca' && r.event.kind === 'expense' && r.event.amount === '1000.00' && r.event.merchant === null && r.event.confidence >= 0.8, JSON.stringify(r.event));
r = p({ channel: 'notification', app: 'myBCA', title: 'Financial Diary', text: 'You spent IDR 25,500.00 at KOPI SENJA.' });
check('mybca notif: merchant kept when named', r.event?.merchant === 'KOPI SENJA' && r.event.amount === '25500.00', JSON.stringify(r.event));
r = p({ channel: 'notification', app: 'SeaBank', ...notif('seabank-notif-qris.txt') });
check('seabank qris: spending 2.000 at Archeikh Studio', r.event?.parser === 'seabank-notif@1' && r.event.kind === 'expense' && r.event.amount === '2000.00' && r.event.merchant === 'Archeikh Studio' && r.event.confidence >= 0.8, JSON.stringify(r.event));
r = p({ channel: 'notification', app: 'DANA Bisnis', ...notif('dana-bisnis-notif-payment-in.txt') });
check('dana bisnis: income 1.000 on DANA', r.event?.parser === 'dana-bisnis-notif@1' && r.event.provider === 'dana' && r.event.kind === 'income' && r.event.amount === '1000.00' && r.event.suggested_category === 'Bisnis' && /Archeikh Studio/.test(r.event.description) && r.event.confidence >= 0.8, JSON.stringify(r.event));
r = p({ channel: 'notification', app: 'WhatsApp', title: 'SeaBank', text: 'Pembayaran QRIS untuk X sebesar 2.000 telah berhasil.' });
check('chat app never parsed, even with bank text', 'skip' in r && r.skip === 'chat_app', JSON.stringify(r));

// ── Engine (migration 032) ───────────────────────────────────────────
console.log('— engine');
const A = '00000000-0000-4000-a000-00000000000a';
const B = '00000000-0000-4000-a000-00000000000b';
const db = await freshDb();
await applyMigrations(db, migrationFiles());
const q = async (sql, params) => (await db.query(sql, params)).rows;
const err = async (sql, params) => {
  try { await db.query(sql, params); return null; } catch (e) { return e.message; }
};
const as = (user) => db.exec(`SELECT set_config('request.jwt.claim.sub', '${user ?? ''}', false)`);
for (const u of [A, B]) {
  await db.exec(`INSERT INTO auth.users (id, email) VALUES ('${u}', '${u}@example.test') ON CONFLICT DO NOTHING;
                 INSERT INTO public.users (id, email) VALUES ('${u}', '${u}@example.test') ON CONFLICT DO NOTHING;`);
}
const acc = {};
for (const [name, id] of [['BCA', '01'], ['BTN', '02'], ['DANA', '03'], ['Jago Utama', '04'], ['Jago Belanja', '05']]) {
  acc[name] = `00000000-0000-4000-c000-0000000000${id}`;
  await db.query(`INSERT INTO financial_accounts (id, user_id, name, opening_balance) VALUES ($1, $2, $3, 0)`, [acc[name], A, name]);
}
await db.exec(`INSERT INTO finance_account_links (user_id, account_id, provider, hint) VALUES
  ('${A}', '${acc.BCA}', 'bca', ''), ('${A}', '${acc.BTN}', 'btn', ''), ('${A}', '${acc.DANA}', 'dana', ''),
  ('${A}', '${acc['Jago Utama']}', 'jago', ''), ('${A}', '${acc['Jago Belanja']}', 'jago', 'Belanja')`);

await as(null);
check('no source without sign-in', (await err(`SELECT * FROM create_finance_source('gmail', 'Gmail')`))?.includes('not_signed_in'));
await as(A);
const tokA = (await q(`SELECT * FROM create_finance_source('android', 'HP')`))[0].token;
const tokMail = (await q(`SELECT * FROM create_finance_source('gmail', 'Gmail')`))[0].token;
await as(B);
const tokB = (await q(`SELECT * FROM create_finance_source('android', 'HP B')`))[0].token;
await as(null);
check('token shape and hash only', /^lfa_[0-9a-f]{64}$/.test(tokA) && (await q(`SELECT count(*)::int n FROM finance_sources WHERE token_hash = $1`, [tokA]))[0].n === 0);

let seq = 0;
const ev = (o) => ({
  channel: 'notification', source_event_id: `e${++seq}`, provider: 'dana', parser: 'test@1', kind: 'expense', status: 'success',
  amount: '10000.00', fee: '0.00', currency: 'IDR', occurred_at: '2026-12-10T03:00:00Z', local_date: '2026-12-10',
  merchant: null, description: null, reference: null, account_hint: null, reported_balance: null, suggested_category: null,
  confidence: 0.95, excerpt: 'x', ...o,
});
const ingest = async (token, events) => (await q(`SELECT finance_ingest($1, $2::jsonb) AS r`, [token, JSON.stringify(events)]))[0].r;
const txs = async () => q(`SELECT type, amount::text, category, account_id, to_account_id, title FROM transactions WHERE user_id = $1 ORDER BY created_at, title`, [A]);
const flow = async () => (await q(`SELECT coalesce(sum(amount) FILTER (WHERE type='income'),0)::text inc, coalesce(sum(amount) FILTER (WHERE type='expense'),0)::text exp FROM transactions WHERE user_id = $1`, [A]))[0];
const reset = () => db.exec(`DELETE FROM finance_events; DELETE FROM transactions; DELETE FROM finance_rules;`);

check('invalid token', (await err(`SELECT finance_ingest($1, '[]'::jsonb)`, ['lfa_' + '0'.repeat(64)]))?.includes('invalid_token'));
check('too many events', (await err(`SELECT finance_ingest($1, $2::jsonb)`, [tokA, JSON.stringify(Array.from({ length: 101 }, () => ev({}))) ]))?.includes('bad_request'));

// Payment (DANA), BCA incoming, BTN outgoing
let res = await ingest(tokA, [ev({ merchant: 'Kopi Senja', suggested_category: 'Makanan & Minuman' })]);
let t = await txs();
check('DANA payment recorded', res.recorded === 1 && t.length === 1 && t[0].type === 'expense' && t[0].amount === '10000.00' && t[0].account_id === acc.DANA && t[0].category === 'Makanan & Minuman', JSON.stringify(t));
res = await ingest(tokMail, [ev({ channel: 'email', provider: 'bca', kind: 'income', amount: '5000000.00', description: 'Gaji', suggested_category: 'Gaji', occurred_at: '2026-12-10T01:00:00Z' })]);
check('BCA income recorded', res.recorded === 1);
res = await ingest(tokMail, [ev({ channel: 'email', provider: 'btn', kind: 'expense', amount: '750000.00', description: 'Cicilan', occurred_at: '2026-12-10T01:30:00Z' })]);
check('BTN outgoing recorded', res.recorded === 1 && (await txs()).length === 3);

// Replay
const same = ev({ amount: '12000.00' });
await ingest(tokA, [same]);
res = await ingest(tokA, [same]);
check('replay is idempotent', res.duplicate === 1 && (await txs()).length === 4, JSON.stringify(res));

// Same transaction from email and notification
await reset();
await ingest(tokA, [ev({ provider: 'bca', amount: '88000.00', occurred_at: '2026-12-10T04:00:00Z' })]);
res = await ingest(tokMail, [ev({ channel: 'email', provider: 'bca', amount: '88000.00', occurred_at: '2026-12-10T04:03:00Z', reference: 'REF999', reported_balance: '1000000.00' })]);
check('email + notification = one transaction', res.duplicate === 1 && (await txs()).length === 1, JSON.stringify(res));
check('duplicate enriches the first event', (await q(`SELECT reference, reported_balance::text FROM finance_events WHERE state = 'recorded'`))[0]?.reference === 'REF999');

// Two different payments with the same amount, same channel
await reset();
res = await ingest(tokA, [ev({ amount: '15000.00', occurred_at: '2026-12-10T05:00:00Z' }), ev({ amount: '15000.00', occurred_at: '2026-12-10T05:01:00Z' })]);
check('two same-amount payments stay two', res.recorded === 2 && (await txs()).length === 2);

// Top-up DANA from BCA with fee: both orders
for (const order of ['out-first', 'in-first']) {
  await reset();
  const out = ev({ channel: 'email', provider: 'bca', kind: 'topup_out', amount: '100000.00', fee: '1000.00', description: 'Top up DANA', occurred_at: '2026-12-10T06:00:00Z' });
  const inn = ev({ provider: 'dana', kind: 'topup_in', amount: '100000.00', description: 'Top up', occurred_at: '2026-12-10T06:02:00Z' });
  const first = order === 'out-first' ? out : inn;
  const second = order === 'out-first' ? inn : out;
  res = await ingest(order === 'out-first' ? tokMail : tokA, [first]);
  check(`top-up ${order}: first side waits`, res.review === 1 && (await txs()).length === 0, JSON.stringify(res));
  res = await ingest(order === 'out-first' ? tokA : tokMail, [second]);
  t = await txs();
  const tr = t.find((x) => x.type === 'transfer');
  check(`top-up ${order}: one transfer BCA → DANA`, tr && tr.account_id === acc.BCA && tr.to_account_id === acc.DANA && tr.amount === '100000.00', JSON.stringify(t));
  const f = await flow();
  check(`top-up ${order}: only the fee is spending`, f.inc === '0' && f.exp === '1000.00' && t.length === 2, JSON.stringify(f));
}

// Only one side arrives: after the wait it becomes income/expense
await reset();
await ingest(tokA, [ev({ provider: 'dana', kind: 'transfer_in', amount: '40000.00', description: 'Dari teman', occurred_at: '2026-12-10T07:00:00Z' })]);
await db.exec(`UPDATE finance_events SET pair_deadline = now() - interval '1 minute'`);
await ingest(tokA, []);
t = await txs();
check('one-sided transfer becomes income after the wait', t.length === 1 && t[0].type === 'income' && t[0].amount === '40000.00', JSON.stringify(t));
// Late other side still converts it
res = await ingest(tokMail, [ev({ channel: 'email', provider: 'bca', kind: 'transfer_out', amount: '40000.00', occurred_at: '2026-12-10T07:10:00Z' })]);
t = await txs();
check('late other side turns it into a transfer', t.length === 1 && t[0].type === 'transfer' && t[0].account_id === acc.BCA && t[0].to_account_id === acc.DANA, JSON.stringify(t));

// A rule names the other account (only the BCA side is ever seen)
await reset();
await db.query(`INSERT INTO finance_rules (user_id, pattern, action, to_account_id) VALUES ($1, 'top up dana', 'transfer', $2)`, [A, acc.DANA]);
res = await ingest(tokMail, [ev({ channel: 'email', provider: 'bca', kind: 'topup_out', amount: '50000.00', description: 'Top Up DANA 0812', occurred_at: '2026-12-10T08:00:00Z' })]);
t = await txs();
check('rule writes the transfer right away', res.recorded === 1 && t[0]?.type === 'transfer' && t[0].to_account_id === acc.DANA, JSON.stringify(t));
res = await ingest(tokA, [ev({ provider: 'dana', kind: 'topup_in', amount: '50000.00', occurred_at: '2026-12-10T08:01:00Z' })]);
check('its echo on DANA is not counted again', res.duplicate === 1 && (await txs()).length === 1, JSON.stringify(res));

// Category and ignore rules
await reset();
await db.query(`INSERT INTO finance_rules (user_id, pattern, action, category, origin) VALUES ($1, 'kopi senja', 'category', 'Hiburan & Hobi', 'learned')`, [A]);
await db.query(`INSERT INTO finance_rules (user_id, pattern, action) VALUES ($1, 'investasi otomatis', 'ignore')`, [A]);
await ingest(tokA, [ev({ merchant: 'Kopi Senja', suggested_category: 'Makanan & Minuman' }), ev({ description: 'Investasi otomatis bulanan' })]);
t = await txs();
check('learned category rule wins over the suggestion', t.length === 1 && t[0].category === 'Hiburan & Hobi', JSON.stringify(t));
check('ignore rule', (await q(`SELECT count(*)::int n FROM finance_events WHERE state = 'ignored' AND reason = 'rule'`))[0].n === 1);

// Status, accounts, confidence, malformed
await reset();
res = await ingest(tokA, [
  ev({ status: 'failed' }), ev({ status: 'pending' }), ev({ provider: 'seabank' }), ev({ confidence: 0.5 }),
  ev({ provider: 'jago', account_hint: 'belanja', amount: '22000.00' }),
  ev({ occurred_at: 'not a date' }),
]);
const states = await q(`SELECT provider, state, reason FROM finance_events ORDER BY source_event_id`);
check('failed is ignored, pending reviewed', states.some((s) => s.reason === 'status_failed' && s.state === 'ignored') && states.some((s) => s.reason === 'status_pending' && s.state === 'review'), JSON.stringify(states));
check('unknown account goes to review', states.some((s) => s.provider === 'seabank' && s.reason === 'unknown_account'));
check('low confidence goes to review', states.some((s) => s.reason === 'low_confidence'));
check('Jago pocket by hint', (await txs()).some((x) => x.account_id === acc['Jago Belanja'] && x.amount === '22000.00'));
check('malformed event is kept as failed, others go on', res.failed === 1 && states.some((s) => s.state === 'failed'), JSON.stringify(res));
check('sync log written', (await q(`SELECT count(*)::int n FROM finance_sync_log`))[0].n > 0);
check('last_seen_at set', (await q(`SELECT last_seen_at FROM finance_sources WHERE kind = 'android' AND user_id = $1`, [A]))[0].last_seen_at !== null);


// Real samples end to end: parse like the API does, then ingest
const viaApi = (raw) => {
  const out = parseMessage(raw, { now: new Date('2026-12-10T03:10:00Z'), timeZone: 'Asia/Jakarta' });
  return [{ ...out.event, source_event_id: raw.id }, ...(out.pair ? [{ ...out.pair, source_event_id: `${raw.id}:pair` }] : [])];
};
const bcaRaw = { channel: 'email', id: 'g-bca-1', sender: 'BCA <bca@bca.co.id>', title: 'Top Up Pocket', text: BCA_MAIL, time: String(Date.parse('2026-12-09T20:06:53Z')) };
await reset();
await db.query(`INSERT INTO financial_accounts (id, user_id, name, opening_balance) VALUES ('00000000-0000-4000-c000-000000000009', $1, 'BCA Dana Darurat', 0)`, [A]);
await db.exec(`INSERT INTO finance_account_links (user_id, account_id, provider, hint) VALUES ('${A}', '00000000-0000-4000-c000-000000000009', 'bca', 'dana darurat')`);
res = await ingest(tokMail, viaApi(bcaRaw));
t = await txs();
check('pocket linked to its own account: one transfer BCA → pocket', (await q(`SELECT count(*)::int n FROM finance_events WHERE state = 'recorded' AND reason = 'transfer_pair'`))[0].n === 2 && t.length === 1 && t[0].type === 'transfer' && t[0].amount === '5000.00' && t[0].account_id === acc.BCA && t[0].to_account_id === '00000000-0000-4000-c000-000000000009', JSON.stringify({ res, t }));
check('pocket top-up is not income or spending', (await flow()).inc === '0' && (await flow()).exp === '0', JSON.stringify(await flow()));
res = await ingest(tokMail, viaApi(bcaRaw));
check('same email again: nothing new', res.duplicate === 2 && (await txs()).length === 1, JSON.stringify(res));

await reset();
await db.exec(`DELETE FROM finance_account_links WHERE hint = 'dana darurat'`);
res = await ingest(tokMail, viaApi(bcaRaw));
check('pocket inside the same account: both sides dropped', res.ignored === 1 && (await txs()).length === 0 && (await q(`SELECT count(*)::int n FROM finance_events WHERE reason = 'same_account' AND state = 'ignored'`))[0].n === 2, JSON.stringify(res));

await reset();
await db.exec(`UPDATE finance_account_links SET hint = '0123' WHERE provider = 'bca' AND hint = ''`);
res = await ingest(tokMail, viaApi(bcaRaw));
check('pocket not linked: waits, pocket side in review', res.review === 2 && (await txs()).length === 0, JSON.stringify(res));
await db.exec(`UPDATE finance_events SET pair_deadline = now() - interval '1 minute' WHERE state = 'pending_pair'`);
await ingest(tokMail, []);
check('after the wait: a possible transfer to confirm, not spending', (await txs()).length === 0 && (await q(`SELECT count(*)::int n FROM finance_events WHERE reason = 'possible_transfer' AND state = 'review'`))[0].n === 2);
await db.exec(`UPDATE finance_account_links SET hint = '' WHERE provider = 'bca' AND hint = '0123'`);

await reset();
res = await ingest(tokMail, viaApi({ channel: 'email', id: 'g-btn-1', sender: 'BTN <balebybtn@btn.co.id>', title: 'Notifikasi Transaksi', text: BTN_MAIL, time: String(Date.parse('2026-12-08T12:04:00Z')) }));
t = await txs();
check('BTN QR payment recorded as spending', res.recorded === 1 && t.length === 1 && t[0].type === 'expense' && t[0].amount === '396000.00' && t[0].account_id === acc.BTN && t[0].title === 'Archeikh Studio', JSON.stringify(t));

await reset();
res = await ingest(tokMail, viaApi({ channel: 'email', id: 'g-jago-1', sender: 'Jago <noreply@jago.com>', text: JAGO_SEND, time: String(Date.parse('2026-08-28T03:19:00Z')) }));
res = await ingest(tokMail, viaApi({ channel: 'email', id: 'g-jago-2', sender: 'Jago <noreply@jago.com>', text: JAGO_DEBIT, time: String(Date.parse('2026-08-28T05:00:00Z')) }));
t = await txs();
check('Jago QRIS and debit card recorded as spending on the Jago account', t.length === 2 && t.every((x) => x.type === 'expense' && x.account_id === acc['Jago Utama']) && t.some((x) => x.amount === '30000.00' && x.category === 'Transportasi') && t.some((x) => x.amount === '4500.00'), JSON.stringify(t));

// Own shop: a bank pays the owner's QRIS, DANA Bisnis says "Pembayaran Masuk" (migration 033)
const N = (o) => ({ ...o, time: String(Date.parse(o.at)) });
const myBcaPay = (id, at) => viaApi(N({ channel: 'notification', id, app: 'myBCA', title: 'Financial Diary', text: 'You spent IDR 1,000.00 at Archeikh Studio.', at }));
const shopIn = (id, at) => viaApi(N({ channel: 'notification', id, app: 'DANA Bisnis', ...notif('dana-bisnis-notif-payment-in.txt'), at }));
const ownShopRule = () => db.exec(`INSERT INTO finance_rules (user_id, pattern, action, to_account_id) VALUES ('${A}', 'Archeikh Studio', 'transfer', '${acc.DANA}')`);
await reset(); await ownShopRule();
await ingest(tokA, myBcaPay('own-1', '2026-12-10T15:00:00Z'));
await ingest(tokA, shopIn('own-2', '2026-12-10T15:00:20Z'));
t = await txs();
check('own shop, bank first: one transfer BCA → DANA', t.length === 1 && t[0].type === 'transfer' && t[0].account_id === acc.BCA && t[0].to_account_id === acc.DANA && t[0].amount === '1000.00', JSON.stringify(t));
check('own shop: not income, not spending', (await flow()).inc === '0' && (await flow()).exp === '0');
await reset(); await ownShopRule();
await ingest(tokA, shopIn('own-3', '2026-12-10T15:00:00Z'));
await ingest(tokA, myBcaPay('own-4', '2026-12-10T15:00:30Z'));
t = await txs();
check('own shop, shop first: its income becomes the transfer', t.length === 1 && t[0].type === 'transfer' && t[0].account_id === acc.BCA && t[0].to_account_id === acc.DANA, JSON.stringify(t));
check('own shop, shop first: both events on one transaction', (await q(`SELECT count(DISTINCT transaction_id)::int n, count(*)::int c FROM finance_events WHERE state = 'recorded'`))[0].n === 1);
const myBcaNoName = (id, at) => viaApi(N({ channel: 'notification', id, app: 'myBCA', ...notif('bca-notif-financial-diary.txt'), at }));
await reset(); await ownShopRule();
await ingest(tokA, myBcaNoName('pay-1', '2026-12-10T17:00:00Z'));
res = await ingest(tokA, shopIn('pay-2', '2026-12-10T17:00:15Z'));
check('myBCA "at Payment", then shop: shop side waits as a possible transfer', res.review === 1 && (await txs()).length === 1 && (await q(`SELECT reason FROM finance_events WHERE source_event_id = 'pay-2'`))[0].reason === 'possible_transfer', JSON.stringify({ res, t: await txs() }));
await reset(); await ownShopRule();
await ingest(tokA, shopIn('pay-3', '2026-12-10T17:00:00Z'));
res = await ingest(tokA, myBcaNoName('pay-4', '2026-12-10T17:00:40Z'));
check('shop, then myBCA "at Payment": bank side waits as a possible transfer', res.review === 1 && (await txs()).length === 1 && (await q(`SELECT reason FROM finance_events WHERE source_event_id = 'pay-4'`))[0].reason === 'possible_transfer', JSON.stringify({ res, t: await txs() }));
await reset();
await ingest(tokA, shopIn('pay-5', '2026-12-10T17:00:00Z'));
res = await ingest(tokA, myBcaNoName('pay-6', '2026-12-10T17:00:40Z'));
check('no own-shop rule: plain income and spending, nothing held', res.recorded === 1 && (await txs()).length === 2);
await reset(); await ownShopRule();
await ingest(tokA, shopIn('cust-1', '2026-12-10T16:00:00Z'));
t = await txs();
check('customer payment to the shop: business income on DANA', t.length === 1 && t[0].type === 'income' && t[0].account_id === acc.DANA && t[0].category === 'Bisnis', JSON.stringify(t));

// Isolation: B's token never touches A's accounts
res = await ingest(tokB, [ev({ amount: '99000.00' })]);
check('other user: no account links, so review, nothing written to A', res.review === 1 && !(await txs()).some((x) => x.amount === '99000.00'));
check('other user event belongs to B', (await q(`SELECT user_id FROM finance_events WHERE amount = 99000`))[0]?.user_id === B);

// Possible transfer with low confidence on one side
await reset();
await ingest(tokMail, [ev({ channel: 'email', provider: 'bca', kind: 'transfer_out', amount: '300000.00', confidence: 0.5, occurred_at: '2026-12-10T09:00:00Z' })]);
res = await ingest(tokA, [ev({ provider: 'dana', kind: 'transfer_in', amount: '300000.00', occurred_at: '2026-12-10T09:01:00Z' })]);
check('unsure pair waits for one tap', res.review === 1 && (await txs()).length === 0 && (await q(`SELECT count(*)::int n FROM finance_events WHERE reason = 'possible_transfer'`))[0].n === 2, JSON.stringify(res));

// Existing data untouched by the migration
check('transactions table keeps its columns', (await q(`SELECT count(*)::int n FROM information_schema.columns WHERE table_name = 'transactions' AND column_name IN ('source','fingerprint')`))[0].n === 0);

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
