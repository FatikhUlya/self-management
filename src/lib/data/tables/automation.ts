// Automatic recording (migration 032): sources, account links, rules, events
// and sync history. Events arrive through /api/finance/ingest; the owner
// reviews the unsure ones here. Making a source token needs cloud mode.
import { createTableStore, type Item } from '../store';
import { supabase } from '@/lib/supabase/client';
import { todayISO } from '@/lib/date';
import { ADJUSTMENT_CATEGORY, accountsStore, transactionsStore, addTransaction, txValues, type TxInput, type TxType } from './money';
import type { TranslationKey } from '@/lib/i18n/id';

export type FinanceEvent = Item<'finance_events'>;
export type FinanceSource = Item<'finance_sources'>;
export type FinanceLink = Item<'finance_account_links'>;
export type FinanceRule = Item<'finance_rules'>;
export type SyncLog = Item<'finance_sync_log'>;

export const financeEventsStore = createTableStore('finance_events', { orderBy: { column: 'occurred_at', ascending: false } });
export const financeSourcesStore = createTableStore('finance_sources', { orderBy: { column: 'created_at' } });
export const financeLinksStore = createTableStore('finance_account_links', { orderBy: { column: 'created_at' } });
export const financeRulesStore = createTableStore('finance_rules', { orderBy: { column: 'created_at' } });
export const syncLogStore = createTableStore('finance_sync_log', { orderBy: { column: 'created_at', ascending: false } });

export const INGEST_PATH = '/api/finance/ingest';
/** 'webhook' is any HTTP sender; the app sets it up as an iPhone Shortcuts automation. */
export type SourceKind = 'gmail' | 'android' | 'webhook';
export const sourceKindLabel = (kind: string) => (kind === 'gmail' ? 'Gmail' : kind === 'webhook' ? 'iPhone' : 'Android');

/** Events waiting for the owner. */
export const needsReview = (e: FinanceEvent) => e.state === 'review' || e.state === 'failed';

/** Whether the parser read an amount. Those without one are listed apart and left out of the "Perlu dicek" count. */
export const hasAmount = (e: Pick<FinanceEvent, 'amount'>) => e.amount !== null && e.amount !== undefined;
/** Waiting and ready to be checked: the number shown on Keuangan and Otomatis. */
export const readyToCheck = (e: FinanceEvent) => needsReview(e) && hasAmount(e);

/** Money in (+1) or out (−1) by kind, like finance_direction() in SQL. */
export function directionOf(kind: string): 1 | -1 | 0 {
  if (['income', 'transfer_in', 'topup_in', 'refund', 'cashback', 'interest'].includes(kind)) return 1;
  if (['expense', 'transfer_out', 'topup_out', 'fee'].includes(kind)) return -1;
  return 0;
}
export const isTransferKind = (kind: string) => ['transfer_in', 'transfer_out', 'topup_in', 'topup_out'].includes(kind);

export const REASON_LABEL: Record<string, TranslationKey> = {
  low_confidence: 'auto_reason_low_confidence',
  unknown_account: 'auto_reason_unknown_account',
  possible_transfer: 'auto_reason_possible_transfer',
  no_pair: 'auto_reason_no_pair',
  no_amount: 'auto_reason_no_amount',
  unknown_kind: 'auto_reason_unknown_kind',
  status_pending: 'auto_reason_pending',
  status_reversal: 'auto_reason_reversal',
  status_failed: 'auto_reason_failed_tx',
  status_cancelled: 'auto_reason_cancelled',
  waiting_pair: 'auto_reason_waiting_pair',
  other_channel: 'auto_reason_other_channel',
  same_reference: 'auto_reason_same_reference',
  transfer_other_side: 'auto_reason_transfer_other_side',
  transfer_pair: 'auto_reason_transfer_pair',
  rule: 'auto_reason_rule',
  rule_transfer: 'auto_reason_rule',
  parsed: 'auto_reason_parsed',
  manual: 'auto_reason_manual',
  adjustment: 'auto_reason_adjustment',
  same_account: 'auto_reason_same_account',
};
export const STATE_LABEL: Record<string, TranslationKey> = {
  recorded: 'auto_state_recorded',
  review: 'auto_state_review',
  duplicate: 'auto_state_duplicate',
  ignored: 'auto_state_ignored',
  pending_pair: 'auto_state_pending_pair',
  failed: 'auto_state_failed',
};
export const reasonLabel = (e: Pick<FinanceEvent, 'reason'>, t: (k: TranslationKey) => string) =>
  e.reason ? (REASON_LABEL[e.reason] ? t(REASON_LABEL[e.reason]) : e.reason) : '';

// ── Sources ──────────────────────────────────────────────────────────
/** Makes a source and returns its token, shown once. Cloud mode only. */
export async function createFinanceSource(kind: SourceKind, name: string): Promise<{ id: string; token: string }> {
  const { data, error } = await supabase.rpc('create_finance_source' as never, { p_kind: kind, p_name: name } as never);
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { id?: string; token?: string } | null;
  if (!row?.id || !row.token) throw new Error('no_token');
  await financeSourcesStore.reload();
  return { id: row.id, token: row.token };
}

/** A source is live when it called in during the last 30 minutes (the Gmail script calls every 5). */
export const sourceLive = (s: FinanceSource, now = Date.now()) => Boolean(s.last_seen_at && now - Date.parse(s.last_seen_at) < 30 * 60_000);

// ── Review ───────────────────────────────────────────────────────────
export interface ReviewInput {
  type: TxType;
  amount: number;
  title: string;
  category: string;
  date: string;
  accountId: string;
  toAccountId: string | null;
  /** Remember this choice for the same merchant next time. */
  learn: boolean;
}

/** The text a learned rule matches: the merchant, else the description. */
export const learnPattern = (e: FinanceEvent) => (e.merchant || '').trim().toLowerCase().slice(0, 80) || null;

/**
 * Writes the transaction the owner confirmed, marks the event (and its pair),
 * and learns a rule. When the pair's other side was already written as income
 * or spending, that row becomes the transfer, so nothing is counted twice.
 */
export async function recordEvent(e: FinanceEvent, input: ReviewInput, pair: FinanceEvent | null, feeTitle: string): Promise<void> {
  const accounts = accountsStore.getSnapshot().items;
  const transfer = input.type === 'transfer';
  const fee = transfer ? Number(e.fee || pair?.fee || 0) : 0;
  const values: TxInput = {
    type: input.type, title: input.title, amount: input.amount, date: input.date, category: input.category,
    accountId: input.accountId, toAccountId: transfer ? input.toAccountId : null, notes: '', recurring: null, fee,
  };
  let txId: string;
  if (transfer && pair?.transaction_id && transactionsStore.getSnapshot().items.some((x) => x.id === pair.transaction_id)) {
    txId = pair.transaction_id;
    await transactionsStore.update(txId, txValues(values, accounts));
  } else {
    txId = (await addTransaction(values, accounts, feeTitle)).id;
  }
  await financeEventsStore.update(e.id, { state: 'recorded', reason: 'manual', transaction_id: txId, account_id: input.accountId });
  if (pair && transfer) {
    await financeEventsStore.update(pair.id, { state: 'recorded', reason: 'transfer_pair', transaction_id: txId, linked_event_id: e.id });
  }
  const pattern = learnPattern(e);
  // A pair whose other side was already recorded is a one-off match (same
  // amount, minutes apart), not something its text predicts: learn nothing.
  const oneOff = Boolean(pair && pair.state === 'recorded');
  if (input.learn && !oneOff && pattern && pattern.length >= 2) {
    const existing = financeRulesStore.getSnapshot().items.find((r) => r.pattern.toLowerCase() === pattern);
    // A transfer rule names the other account, seen from this event's side.
    const other = directionOf(e.kind) < 0 ? input.toAccountId : input.accountId;
    const rule = transfer && other
      ? { action: 'transfer', category: null, to_account_id: other }
      : { action: 'category', category: input.category, to_account_id: null };
    if (existing) await financeRulesStore.update(existing.id, rule);
    else await financeRulesStore.add({ pattern, provider: null, origin: 'learned', hits: 0, last_hit_at: null, ...rule });
  }
}

/**
 * The other side of a possible transfer, either way round. It may already be
 * recorded as income or spending (a payment to the owner's own shop, migration
 * 033): confirming turns that transaction into the transfer.
 */
export const pairOf = (e: FinanceEvent, events: FinanceEvent[]) =>
  events.find((x) => x.id !== e.id && (x.id === e.linked_event_id || x.linked_event_id === e.id)
    && (needsReview(x) || (e.reason === 'possible_transfer' && x.id === e.linked_event_id && x.state === 'recorded'))) ?? null;

/** Writes a few at a time and returns the events that could not be saved. */
async function updateEvents(events: FinanceEvent[], patch: (e: FinanceEvent) => Pick<FinanceEvent, 'state' | 'reason'>): Promise<FinanceEvent[]> {
  const failed: FinanceEvent[] = [];
  for (let i = 0; i < events.length; i += 8) {
    await Promise.all(events.slice(i, i + 8).map((e) => financeEventsStore.update(e.id, patch(e)).catch(() => void failed.push(e))));
  }
  return failed;
}
export const ignoreEvents = (events: FinanceEvent[]) => updateEvents(events, () => ({ state: 'ignored', reason: 'manual' }));
/** Undo: each event gets back the state and reason it had. */
export const restoreEvents = (events: FinanceEvent[]) => updateEvents(events, (e) => ({ state: e.state, reason: e.reason }));

// ── Reconciliation ───────────────────────────────────────────────────
export interface ReportedBalance {
  amount: number;
  /** When the bank said it, and that day (local), which the balance is compared at. */
  at: string;
  date: string;
}

/** The latest balance a bank reported for each account (from its messages). */
export function reportedBalances(events: FinanceEvent[]): Map<string, ReportedBalance> {
  const out = new Map<string, ReportedBalance>();
  for (const e of events) {
    if (!e.account_id || e.reported_balance === null || e.reported_balance === undefined) continue;
    if (e.channel === 'manual') continue;
    const prev = out.get(e.account_id);
    if (!prev || e.occurred_at > prev.at) out.set(e.account_id, { amount: Number(e.reported_balance), at: e.occurred_at, date: e.local_date });
  }
  return out;
}


/**
 * Brings an account's balance to what the bank reported on `date`: one income
 * or spending row in "Penyesuaian Saldo" on that day (so later days stay
 * right), plus an event that says why (audit trail).
 */
export async function adjustBalance(accountId: string, calculated: number, reported: number, note: string, date: string = todayISO()): Promise<void> {
  const diff = Math.round((reported - calculated) * 100) / 100;
  if (diff === 0) return;
  const accounts = accountsStore.getSnapshot().items;
  const tx = await addTransaction(
    { type: diff > 0 ? 'income' : 'expense', title: note, amount: Math.abs(diff), date, category: ADJUSTMENT_CATEGORY, accountId, toAccountId: null, notes: note, recurring: null, fee: 0 },
    accounts,
    '',
  );
  await financeEventsStore.add({
    channel: 'manual', source_event_id: `adj_${tx.id}`, provider: 'manual', parser: null, kind: 'adjustment', status: 'success',
    amount: Math.abs(diff), fee: 0, currency: 'IDR', occurred_at: new Date().toISOString(), local_date: date,
    merchant: null, description: note, reference: null, account_hint: null, reported_balance: reported, suggested_category: ADJUSTMENT_CATEGORY,
    confidence: 1, state: 'recorded', reason: 'adjustment', account_id: accountId, transaction_id: tx.id, linked_event_id: null,
    excerpt: null, pair_deadline: null, source_id: null,
  });
}
