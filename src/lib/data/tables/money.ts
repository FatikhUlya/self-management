// Money: accounts, transactions (income, expense, transfer), budgets,
// assets, debts and the wishlist. Savings live in lifeGoals.ts (savingsStore).
import { z } from 'zod';
import { createTableStore, type Item, type NewItem } from '../store';
import { addMonths, diffDays } from '@/lib/date';
import { getPeriod, shiftPeriod, type PeriodType } from '@/lib/period';
import type { TranslationKey } from '@/lib/i18n/id';

export type Transaction = Item<'transactions'>;
export type Account = Item<'financial_accounts'>;
export type Budget = Item<'budgets'>;
export type Asset = Item<'assets'>;
export type Debt = Item<'debts'>;
export type WishItem = Item<'wishlist_items'>;

export const TX_TYPES = ['expense', 'income', 'transfer'] as const;
export type TxType = (typeof TX_TYPES)[number];
export const TX_TYPE_LABEL: Record<TxType, TranslationKey> = { expense: 'fin_type_expense', income: 'fin_type_income', transfer: 'fin_type_transfer' };

const transactionSchema = z.object({
  title: z.string().trim().min(1, 'ui_required'),
  amount: z.number().positive('fin_amount_required'),
  type: z.enum(TX_TYPES),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const transactionsStore = createTableStore('transactions', {
  orderBy: { column: 'date', ascending: false },
  validate: (t) => {
    transactionSchema.parse({ ...t, amount: Number(t.amount) });
    if (t.type === 'transfer' && t.to_account_id && t.to_account_id === t.account_id) throw new Error('fin_same_account');
  },
});
export const accountsStore = createTableStore('financial_accounts', { orderBy: { column: 'created_at' } });
export const budgetsStore = createTableStore('budgets', { orderBy: { column: 'created_at' } });
export const assetsStore = createTableStore('assets', { orderBy: { column: 'created_at' } });
export const debtsStore = createTableStore('debts', { orderBy: { column: 'created_at' } });
export const wishlistStore = createTableStore('wishlist_items', { orderBy: { column: 'created_at' } });

// ── Categories (one list; stored as these Indonesian names) ──
const EXPENSE_CATEGORIES = [
  'Makanan & Minuman', 'Transportasi', 'Belanja & Kebutuhan', 'Tagihan & Utilitas', 'Kesehatan', 'Pendidikan',
  'Hiburan & Hobi', 'Keluarga & Sosial', 'Ibadah & Donasi', 'Investasi', 'Biaya Admin', 'Lainnya',
] as const;
const INCOME_CATEGORIES = ['Gaji', 'Bisnis', 'Investasi', 'Hadiah', 'Lainnya'] as const;
const FEE_CATEGORY = 'Biaya Admin';
/** Balance corrections (automatic recording): they move a balance but are neither income nor spending. */
export const ADJUSTMENT_CATEGORY = 'Penyesuaian Saldo';
const CATEGORY_KEY: Record<string, TranslationKey> = {
  'Makanan & Minuman': 'fcat_food',
  Transportasi: 'fcat_transport',
  'Belanja & Kebutuhan': 'fcat_shopping',
  'Tagihan & Utilitas': 'fcat_bills',
  Kesehatan: 'fcat_health',
  Pendidikan: 'fcat_education',
  'Hiburan & Hobi': 'fcat_fun',
  'Keluarga & Sosial': 'fcat_family',
  'Ibadah & Donasi': 'fcat_giving',
  Investasi: 'fcat_investment',
  'Biaya Admin': 'fcat_fee',
  'Penyesuaian Saldo': 'fcat_adjustment',
  Lainnya: 'fcat_other',
  Gaji: 'fcat_salary',
  Bisnis: 'fcat_business',
  Hadiah: 'fcat_gift',
  Transfer: 'fcat_transfer',
};
/** Label of a category; a custom (old) category shows as it was written. */
export function categoryLabel(cat: string, t: (k: TranslationKey) => string): string {
  return CATEGORY_KEY[cat] ? t(CATEGORY_KEY[cat]) : cat;
}
export function categoriesFor(type: TxType, used: string[] = []): string[] {
  if (type === 'transfer') return [];
  const base: string[] = [...(type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES)];
  for (const c of used) if (c && c !== 'Transfer' && !base.includes(c)) base.push(c);
  return base;
}

export const RECURRING_INTERVALS = ['daily', 'weekly', 'monthly', 'yearly'] as const;
export type RecurringInterval = (typeof RECURRING_INTERVALS)[number];
export const RECURRING_LABEL: Record<RecurringInterval, TranslationKey> = {
  daily: 'fin_every_day', weekly: 'fin_every_week', monthly: 'fin_every_month', yearly: 'fin_every_year',
};

// ── Accounts and balances ──────────────────────────────────
/** The old app filed a transaction with no account under "Tunai". */
export const DEFAULT_ACCOUNT_NAME = 'Tunai';
const norm = (s: string | null | undefined) => (s || '').trim().toLowerCase();

export const isArchivedAccount = (a: Account) => Boolean(a.archived_at);
export function compareAccounts(a: Account, b: Account): number {
  return (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || (a.created_at ?? '').localeCompare(b.created_at ?? '');
}

/** Account of a transaction: by id, or (rows from before migration) by name. */
export function accountIdOf(t: Pick<Transaction, 'account_id' | 'account'>, accounts: Account[]): string | null {
  if (t.account_id) return t.account_id;
  const name = norm(t.account) || norm(DEFAULT_ACCOUNT_NAME);
  return accounts.find((a) => norm(a.name) === name)?.id ?? null;
}

/** Whether the transaction is dated before its account's opening balance (already inside it). */
export function beforeOpening(date: string, account: Account | undefined): boolean {
  return Boolean(account?.opening_date && date < account.opening_date);
}

export interface AccountBalance {
  account: Account;
  opening: number;
  balance: number;
  /** Transactions counted in the balance. */
  counted: number;
  /** Transactions dated before the opening date: inside the opening balance. */
  preOpening: number;
}

/**
 * Balance per account: the opening balance on its opening date, plus income,
 * minus spending, plus/minus transfers dated on or after that date. Without
 * an opening balance every transaction counts (as in the old app).
 */
export function balances(accounts: Account[], txs: Transaction[]): { rows: AccountBalance[]; total: number; unassigned: number } {
  const byId = new Map(accounts.map((a) => [a.id, { account: a, opening: a.opening_date ? Number(a.opening_balance) || 0 : 0, balance: 0, counted: 0, preOpening: 0 }]));
  for (const r of Array.from(byId.values())) r.balance = r.opening;
  let unassigned = 0;
  const apply = (id: string | null, date: string, delta: number) => {
    const row = id ? byId.get(id) : undefined;
    if (!row) {
      unassigned++;
      return;
    }
    if (beforeOpening(date, row.account)) {
      row.preOpening++;
      return;
    }
    row.balance += delta;
    row.counted++;
  };
  for (const t of txs) {
    const n = Number(t.amount) || 0;
    const from = accountIdOf(t, accounts);
    if (t.type === 'income') apply(from, t.date, n);
    else if (t.type === 'expense') apply(from, t.date, -n);
    else if (t.type === 'transfer') {
      apply(from, t.date, -n);
      if (t.to_account_id) apply(t.to_account_id, t.date, n);
    }
  }
  const rows = Array.from(byId.values());
  return { rows, total: rows.reduce((s, r) => s + r.balance, 0), unassigned };
}

/** Income and spending in a date range; transfers between own accounts and balance corrections are neither. */
export function cashflow(items: Transaction[], from: string, to: string): { income: number; expense: number } {
  let income = 0;
  let expense = 0;
  for (const t of items) {
    if (t.date < from || t.date > to || t.category === ADJUSTMENT_CATEGORY) continue;
    const n = Number(t.amount) || 0;
    if (t.type === 'income') income += n;
    else if (t.type === 'expense') expense += n;
  }
  return { income, expense };
}

/** Spending per category in a range, largest first. */
export function spendingByCategory(items: Transaction[], from: string, to: string): [string, number][] {
  const map = new Map<string, number>();
  for (const t of items) {
    if (t.type !== 'expense' || t.date < from || t.date > to || t.category === ADJUSTMENT_CATEGORY) continue;
    map.set(t.category, (map.get(t.category) ?? 0) + (Number(t.amount) || 0));
  }
  return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
}

// ── Writing a transaction ───────────────────────────────────
export interface TxInput {
  type: TxType;
  title: string;
  amount: number;
  date: string;
  category: string;
  accountId: string | null;
  toAccountId: string | null;
  notes: string;
  recurring: RecurringInterval | null;
  /** Transfer only: admin fee, written as its own expense from the source account. */
  fee: number;
}

export function txValues(input: TxInput, accounts: Account[]): NewItem<'transactions'> {
  const name = accounts.find((a) => a.id === input.accountId)?.name ?? '';
  return {
    type: input.type,
    title: input.title.trim(),
    amount: input.amount,
    date: input.date,
    category: input.type === 'transfer' ? 'Transfer' : input.category,
    account: name,
    account_id: input.accountId,
    to_account_id: input.type === 'transfer' ? input.toAccountId : null,
    notes: input.notes.trim() || null,
    is_recurring: Boolean(input.recurring),
    recurring_interval: input.recurring,
  };
}

/** Adds a transaction; a transfer with a fee also adds the fee as spending. */
export async function addTransaction(input: TxInput, accounts: Account[], feeTitle: string): Promise<Transaction> {
  const tx = await transactionsStore.add(txValues(input, accounts));
  if (input.type === 'transfer' && input.fee > 0) {
    await transactionsStore.add({
      ...txValues({ ...input, type: 'expense', amount: input.fee, category: FEE_CATEGORY, toAccountId: null, recurring: null, notes: '' }, accounts),
      title: feeTitle,
    });
  }
  return tx;
}

// ── Budgets ─────────────────────────────────────────────────
export const BUDGET_PERIODS = ['weekly', 'monthly', 'yearly'] as const;
export type BudgetPeriod = (typeof BUDGET_PERIODS)[number];
export const BUDGET_PERIOD_LABEL: Record<BudgetPeriod, TranslationKey> = { weekly: 'fin_weekly', monthly: 'fin_monthly', yearly: 'fin_yearly' };
export const budgetPeriodOf = (b: Budget): BudgetPeriod => ((BUDGET_PERIODS as readonly string[]).includes(b.period ?? '') ? (b.period as BudgetPeriod) : 'monthly');
const BUDGET_RANGE: Record<BudgetPeriod, 'week' | 'month' | 'year'> = { weekly: 'week', monthly: 'month', yearly: 'year' };
/** Budget period that matches a view period (a quarter has none). */
export const budgetPeriodFor = (type: PeriodType): BudgetPeriod | null =>
  type === 'week' ? 'weekly' : type === 'month' ? 'monthly' : type === 'year' ? 'yearly' : null;
/** The week, month or year of `date` a budget applies to. */
export const budgetRange = (b: Budget, date: string) => getPeriod(BUDGET_RANGE[budgetPeriodOf(b)], date);

export interface BudgetSummary {
  /** The categories that have a budget, as stored. */
  categories: string[];
  limit: number;
  /** Spending in those categories only. */
  spent: number;
  /** Share of the limit used, in whole percent. */
  pct: number;
}

/**
 * The budgets of one kind (weekly, monthly, yearly) added up, against the
 * spending in their own categories. Spending in a category without a budget
 * is never part of it. Every page that shows "the budget" uses this. Null
 * when there is no such budget.
 */
export function budgetSummary(budgets: Budget[], txs: Transaction[], period: BudgetPeriod | null, range: { start: string; end: string }): BudgetSummary | null {
  const limits = new Map(budgets.filter((b) => budgetPeriodOf(b) === period).map((b) => [b.category, Number(b.limit_amount) || 0]));
  const limit = Array.from(limits.values()).reduce((s, v) => s + v, 0);
  if (limit <= 0) return null;
  const spent = spendingByCategory(txs, range.start, range.end).filter(([c]) => limits.has(c)).reduce((s, [, a]) => s + a, 0);
  return { categories: Array.from(limits.keys()), limit, spent, pct: Math.round((spent / limit) * 100) };
}

/** What the budget covers: "Anggaran Makanan & minuman", or "Anggaran 3 kategori". */
export function budgetTitle(s: BudgetSummary, t: (k: TranslationKey, vars?: Record<string, string | number>) => string): string {
  return s.categories.length === 1
    ? t('fin_budget_of', { category: categoryLabel(s.categories[0], t) })
    : t('fin_budget_of_many', { count: s.categories.length });
}

/** Same-type period just before `range` (for "vs last month"). */
export function previousRange(type: PeriodType, anchor: string, locale: 'id' | 'en' = 'id') {
  return getPeriod(type, shiftPeriod(type, anchor, -1), locale);
}

export type PaceStatus = 'on_track' | 'fast' | 'over';
export interface BudgetPace {
  spent: number;
  limit: number;
  /** limit − spent; negative when over. */
  left: number;
  /** Whether `today` falls inside the range. */
  current: boolean;
  /** Days left including today (current range only). */
  daysLeft: number;
  /** What is left spread over the days left; null when nothing is left or the range is not current. */
  perDay: number | null;
  /** Share of the range that has passed, 0–1. */
  elapsed: number;
  status: PaceStatus;
}

/**
 * Spending against a limit and the time that has passed. "Fast" means more
 * than the even share of the limit for the days so far (with 10% slack), so
 * half the budget gone on day 5 reads differently from half gone on day 25.
 */
export function budgetPace(spent: number, limit: number, range: { start: string; end: string }, today: string): BudgetPace {
  const total = diffDays(range.start, range.end) + 1;
  const current = today >= range.start && today <= range.end;
  const elapsedDays = today < range.start ? 0 : today > range.end ? total : diffDays(range.start, today) + 1;
  const elapsed = total > 0 ? elapsedDays / total : 1;
  const left = limit - spent;
  const daysLeft = current ? diffDays(today, range.end) + 1 : 0;
  const status: PaceStatus = spent > limit ? 'over' : current && spent > limit * elapsed * 1.1 ? 'fast' : 'on_track';
  return { spent, limit, left, current, daysLeft, perDay: current && left > 0 ? left / daysLeft : null, elapsed, status };
}

/** Spending per day in a range (expenses only), keyed by ISO date. */
export function dailySpending(items: Transaction[], from: string, to: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of items) {
    if (t.type !== 'expense' || t.date < from || t.date > to || t.category === ADJUSTMENT_CATEGORY) continue;
    map.set(t.date, (map.get(t.date) ?? 0) + (Number(t.amount) || 0));
  }
  return map;
}

// ── Debts ───────────────────────────────────────────────────
/** Debts still owed with a due date on or before `until`, earliest (past due) first. */
export function dueDebts(debts: Debt[], until: string): Debt[] {
  return debts
    .filter((d) => (Number(d.remaining_amount) || 0) > 0 && d.next_due_date && d.next_due_date <= until)
    .sort((a, b) => (a.next_due_date ?? '').localeCompare(b.next_due_date ?? ''));
}

/** The amount a payment starts with: the installment, never more than what is left. */
export const suggestedInstallment = (d: Debt): number | null =>
  Math.min(Number(d.monthly_installment) || Number(d.remaining_amount) || 0, Number(d.remaining_amount) || 0) || null;

/** After an installment: what is left, and the next due date a month later. */
export function afterInstallment(d: Debt, paid: number): Pick<Debt, 'remaining_amount' | 'next_due_date'> {
  return {
    remaining_amount: Math.max(0, (Number(d.remaining_amount) || 0) - paid),
    next_due_date: d.next_due_date ? addMonths(d.next_due_date, 1) : null,
  };
}

// ── Assets ──────────────────────────────────────────────────
export const ASSET_CATEGORIES = ['Kas & Bank', 'Emas & Logam Mulia', 'Properti', 'Kendaraan', 'Saham & Reksadana', 'Kripto', 'Lainnya'] as const;
export const ASSET_CATEGORY_KEY: Record<string, TranslationKey> = {
  'Kas & Bank': 'fasset_cash',
  'Emas & Logam Mulia': 'fasset_gold',
  Properti: 'fasset_property',
  Kendaraan: 'fasset_vehicle',
  'Saham & Reksadana': 'fasset_stocks',
  Kripto: 'fasset_crypto',
  Lainnya: 'fcat_other',
};

// ── Wishlist ────────────────────────────────────────────────
export const WISH_STATUSES = ['planned', 'postponed', 'bought', 'cancelled'] as const;
export type WishStatus = (typeof WISH_STATUSES)[number];
export const WISH_STATUS_LABEL: Record<WishStatus, TranslationKey> = {
  planned: 'wish_planned', postponed: 'wish_postponed', bought: 'wish_bought', cancelled: 'wish_cancelled',
};
export const URGENCIES = ['high', 'medium', 'low'] as const;
export type Urgency = (typeof URGENCIES)[number];
export const URGENCY_LABEL: Record<Urgency, TranslationKey> = { high: 'wish_urgency_high', medium: 'wish_urgency_medium', low: 'wish_urgency_low' };
export const wishStatusOf = (w: WishItem): WishStatus => ((WISH_STATUSES as readonly string[]).includes(w.status ?? '') ? (w.status as WishStatus) : 'planned');
export const urgencyOf = (w: WishItem): Urgency => ((URGENCIES as readonly string[]).includes(w.urgency ?? '') ? (w.urgency as Urgency) : 'medium');

/** Transactions as CSV (the old ledger's columns), for a spreadsheet. */
export function transactionsCsv(txs: Transaction[], accounts: Account[], headers: string[]): string {
  const cell = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const accountName = (t: Transaction) => accounts.find((a) => a.id === accountIdOf(t, accounts))?.name ?? t.account ?? '';
  const rows = [...txs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => [t.id, t.date, t.title, t.amount, t.type, t.category, accountName(t), t.notes].map(cell).join(','));
  // The BOM lets spreadsheet apps read the file as UTF-8.
  return '\uFEFF' + [headers.map(cell).join(','), ...rows].join('\n');
}
