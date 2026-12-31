// Recurring transactions (migration 037): schedules, and the drafts they give
// when a date comes due. Drafts are worked out here and never stored; only the
// answer to a due date is (recorded, already there, skipped).
import { z } from 'zod';
import { addDays, addMonths, diffDays } from '@/lib/date';
import { createTableStore, type Item } from '../store';
import { directionOf, readyToCheck, type FinanceEvent } from './automation';
import {
  accountIdOf, addTransaction, transactionsStore, RECURRING_INTERVALS,
  type Account, type Debt, type RecurringInterval, type Transaction,
} from './money';

export type Schedule = Item<'recurring_transactions'>;
export type RecurringEntry = Item<'recurring_entries'>;

export const scheduleSchema = z.object({
  title: z.string().trim().min(1, 'ui_required'),
  amount: z.number().positive('fin_amount_required'),
  type: z.enum(['expense', 'income']),
  repeat_every: z.enum(RECURRING_INTERVALS),
});

export const schedulesStore = createTableStore('recurring_transactions', {
  orderBy: { column: 'created_at' },
  validate: (s) => {
    scheduleSchema.parse({ ...s, amount: Number(s.amount) });
  },
});
export const recurringEntriesStore = createTableStore('recurring_entries', { orderBy: { column: 'due_date' } });

export const isInterval = (v: string | null | undefined): v is RecurringInterval => (RECURRING_INTERVALS as readonly string[]).includes(v ?? '');
type Repeats = Pick<Schedule, 'repeat_every' | 'anchor_date'>;

/** The n-th date counted from the anchor. In a short month the 29th–31st become its last day, and the next month is full again. */
export function occurrence(s: Repeats, n: number): string {
  if (s.repeat_every === 'daily') return addDays(s.anchor_date, n);
  if (s.repeat_every === 'weekly') return addDays(s.anchor_date, n * 7);
  return addMonths(s.anchor_date, s.repeat_every === 'yearly' ? n * 12 : n);
}

/** The first date of the schedule on or after `date`, and its number. */
function firstFrom(s: Repeats, date: string): { n: number; date: string } {
  const days = Math.max(0, diffDays(s.anchor_date, date));
  const step = { daily: 1, weekly: 7, monthly: 31, yearly: 366 }[s.repeat_every as RecurringInterval];
  let n = Math.floor(days / step);
  while (occurrence(s, n) < date) n++;
  return { n, date: occurrence(s, n) };
}

const answered = (entries: RecurringEntry[], id: string) => new Set(entries.filter((e) => e.recurring_id === id).map((e) => e.due_date));

/** The next date still open, from today on. */
export function nextDate(s: Schedule, entries: RecurringEntry[], today: string): string {
  const done = answered(entries, s.id);
  let { n, date } = firstFrom(s, s.from_date > today ? s.from_date : today);
  while (done.has(date)) date = occurrence(s, ++n);
  return date;
}

// ── Installments keep their own flow (debts) ────────────────
const PAY_WORDS = /\b(?:cicilan|angsuran|kredit|utang|hutang|bayar|pembayaran|installment|payment|debt)\b/g;
const NOT_WORDS = new RegExp(String.raw`[^\p{L}\p{N}]+`, 'gu');
const plain = (s: string) => s.toLowerCase().replace(PAY_WORDS, ' ').replace(NOT_WORDS, ' ').trim();

/**
 * The open debt whose installment this is: the same name ("Cicilan motor" and
 * the debt "Motor"), or the same monthly bill on (nearly) the same day.
 */
export function debtOf(s: Pick<Schedule, 'type' | 'title' | 'amount' | 'category' | 'repeat_every' | 'anchor_date'>, debts: Debt[]): Debt | null {
  if (s.type !== 'expense') return null;
  return debts.find((d) => {
    if (!((Number(d.remaining_amount) || 0) > 0)) return false;
    const name = plain(d.name);
    if (name && name === plain(s.title)) return true;
    if (s.repeat_every !== 'monthly' || s.category !== 'Tagihan & Utilitas' || !d.next_due_date || Number(d.monthly_installment) !== Number(s.amount)) return false;
    // Counted from a month earlier, so a schedule that starts after the due date is compared too.
    const back = { ...s, anchor_date: addMonths(s.anchor_date, -12) };
    return diffDays(d.next_due_date, firstFrom(back, addDays(d.next_due_date, -SIMILAR_DAYS)).date) <= SIMILAR_DAYS;
  }) ?? null;
}

// ── Drafts ──────────────────────────────────────────────────
export interface Draft {
  key: string;
  schedule: Schedule;
  due: string;
}

/** Every due date up to today without an answer, oldest first. None for a paused or stopped schedule, or an installment. */
export function dueDrafts(schedules: Schedule[], entries: RecurringEntry[], debts: Debt[], today: string): Draft[] {
  const out: Draft[] = [];
  for (const s of schedules) {
    if (s.status !== 'active' || debtOf(s, debts)) continue;
    const done = answered(entries, s.id);
    for (let { n, date } = firstFrom(s, s.from_date); date <= today; date = occurrence(s, ++n)) {
      if (!done.has(date)) out.push({ key: `${s.id}:${date}`, schedule: s, due: date });
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.schedule.title.localeCompare(b.schedule.title));
}

const SIMILAR_DAYS = 3;
/** "Close" amounts: up to a tenth more or less, such as a bill with an admin fee. */
const SIMILAR_SHARE = 0.1;

export interface Match {
  /** A transaction that may already be this one. */
  transaction?: Transaction;
  /** Or an automatic one still waiting in Otomatis. */
  event?: FinanceEvent;
}

/** What may already be recorded, per draft. One transaction is never offered for two drafts. */
export function findMatches(drafts: Draft[], entries: RecurringEntry[], txs: Transaction[], events: FinanceEvent[], accounts: Account[]): Map<string, Match> {
  const linked = new Set(entries.map((e) => e.transaction_id).filter(Boolean));
  const pairs: { key: string; id: string; days: number; gap: number; match: Match }[] = [];
  const near = (d: Draft, date: string, amount: number, accountId: string | null) => {
    const want = Number(d.schedule.amount);
    const days = Math.abs(diffDays(d.due, date));
    const gap = Math.abs(amount - want) / want;
    const sameAccount = !accountId || !d.schedule.account_id || accountId === d.schedule.account_id;
    return days <= SIMILAR_DAYS && gap <= SIMILAR_SHARE && sameAccount ? { days, gap } : null;
  };
  const waiting = events.filter((e) => readyToCheck(e) && !e.transaction_id);
  const free = txs.filter((x) => !linked.has(x.id));
  for (const d of drafts) {
    for (const x of free) {
      const n = x.type === d.schedule.type && near(d, x.date, Number(x.amount), accountIdOf(x, accounts));
      if (n) pairs.push({ key: d.key, id: x.id, ...n, match: { transaction: x } });
    }
    for (const e of waiting) {
      const n = directionOf(e.kind) === (d.schedule.type === 'income' ? 1 : -1) && near(d, e.local_date, Number(e.amount), e.account_id);
      // After any transaction: this one is not recorded yet.
      if (n) pairs.push({ key: d.key, id: e.id, days: n.days + 10, gap: n.gap, match: { event: e } });
    }
  }
  pairs.sort((a, b) => a.days - b.days || a.gap - b.gap);
  const out = new Map<string, Match>();
  const used = new Set<string>();
  for (const p of pairs) {
    if (out.has(p.key) || used.has(p.id)) continue;
    out.set(p.key, p.match);
    used.add(p.id);
  }
  return out;
}

// ── Answers. Each returns how to undo it. ───────────────────
type Undo = () => Promise<void>;

async function answer(d: Draft, result: 'recorded' | 'matched' | 'skipped', transactionId: string | null): Promise<RecurringEntry> {
  if (answered(recurringEntriesStore.getSnapshot().items, d.schedule.id).has(d.due)) throw new Error('already answered');
  return recurringEntriesStore.add({ recurring_id: d.schedule.id, due_date: d.due, result, transaction_id: transactionId });
}

/** Ties a transaction that was just made to its due date. If that fails the transaction goes too, so it can't be counted twice. */
export async function linkRecorded(d: Draft, made: string[]): Promise<Undo> {
  try {
    const entry = await answer(d, 'recorded', made[0]);
    return async () => {
      await recurringEntriesStore.remove(entry.id);
      for (const id of made) await transactionsStore.remove(id);
    };
  } catch (e) {
    for (const id of made) await transactionsStore.remove(id);
    throw e;
  }
}

export async function recordDraft(d: Draft, accounts: Account[]): Promise<Undo> {
  const s = d.schedule;
  const tx = await addTransaction(
    {
      type: s.type as 'expense' | 'income', title: s.title, amount: Number(s.amount), date: d.due, category: s.category, accountId: s.account_id,
      toAccountId: null, notes: s.notes ?? '', recurring: isInterval(s.repeat_every) ? s.repeat_every : null, fee: 0,
    },
    accounts,
    '',
  );
  return linkRecorded(d, [tx.id]);
}

export async function matchDraft(d: Draft, tx: Transaction): Promise<Undo> {
  const entry = await answer(d, 'matched', tx.id);
  return () => recurringEntriesStore.remove(entry.id);
}

export async function skipDraft(d: Draft): Promise<Undo> {
  const entry = await answer(d, 'skipped', null);
  return () => recurringEntriesStore.remove(entry.id);
}

/** Changes schedules and returns how to put the old values back. */
export async function patchSchedules(list: Schedule[], patch: Partial<Pick<Schedule, 'status' | 'from_date'>>): Promise<Undo> {
  const undo = async () => {
    for (const s of list) await schedulesStore.update(s.id, { status: s.status, from_date: s.from_date });
  };
  try {
    for (const s of list) await schedulesStore.update(s.id, patch);
  } catch (e) {
    await undo().catch(() => undefined);
    throw e;
  }
  return undo;
}

// ── Old marked transactions, offered but never turned on by themselves ──
export interface Candidate {
  key: string;
  /** The latest one; the schedule starts from its values. */
  latest: Transaction;
  count: number;
  every: RecurringInterval;
}

const MONTH_WORDS = /\b(?:jan(?:uari|uary)?|feb(?:ruari|ruary)?|mar(?:et|ch)?|apr(?:il)?|mei|may|jun[ie]?|jul[iy]?|agu(?:stus)?|agt|aug(?:ust)?|sep(?:t|tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?|bulan|month|minggu|week|ke)\b/g;
const NOT_LETTERS = new RegExp(String.raw`[^\p{L}]+`, 'gu');
/** "Internet Juli 2026" and "internet agustus" are the same one. */
function groupKey(x: { type: string; title: string; category: string }, accountId: string | null): string {
  const name = x.title.toLowerCase().replace(MONTH_WORDS, ' ').replace(NOT_LETTERS, ' ').trim();
  return [x.type, accountId ?? '', name || x.category.toLowerCase()].join('|');
}

/** Transactions marked "Rutin" that have no schedule yet, those that look the same as one, latest first. */
export function candidates(txs: Transaction[], schedules: Schedule[], entries: RecurringEntry[], accounts: Account[]): Candidate[] {
  const linked = new Set(entries.map((e) => e.transaction_id).filter(Boolean));
  const taken = new Set(schedules.map((s) => groupKey(s, s.account_id)));
  const groups = new Map<string, Candidate>();
  for (const x of txs) {
    if (!x.is_recurring || !isInterval(x.recurring_interval) || x.type === 'transfer' || linked.has(x.id)) continue;
    const key = groupKey(x, accountIdOf(x, accounts));
    if (taken.has(key)) continue;
    const g = groups.get(key);
    if (!g) groups.set(key, { key, latest: x, count: 1, every: x.recurring_interval });
    else {
      g.count++;
      if (x.date > g.latest.date) Object.assign(g, { latest: x, every: x.recurring_interval });
    }
  }
  return Array.from(groups.values()).sort((a, b) => b.latest.date.localeCompare(a.latest.date));
}

/** When a candidate would come due next: after its latest one, today at the earliest. */
export function candidateNext(c: Candidate, today: string): string {
  const after = addDays(c.latest.date, 1);
  return firstFrom({ repeat_every: c.every, anchor_date: c.latest.date }, after > today ? after : today).date;
}
