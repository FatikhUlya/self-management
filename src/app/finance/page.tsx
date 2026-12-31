'use client';

// Ringkasan: what is left to spend first, then where the money went, what is
// coming due, every day of the month, and the accounts. Everything below the
// period picker follows the period.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { MoneyValue } from '@/components/finance/MoneyValue';
import { TransactionSheet } from '@/components/finance/TransactionSheet';
import { PaymentSheet } from '@/components/finance/PaymentSheet';
import { LeftToSpendHero } from '@/components/finance/LeftToSpendHero';
import { CategoryBreakdown, ChangeNote, type CategoryRow } from '@/components/finance/CategoryBreakdown';
import { SpendingCalendar } from '@/components/finance/SpendingCalendar';
import { DueList } from '@/components/finance/DueList';
import { useAccounts } from '@/components/finance/useAccounts';
import { usePayInstallment } from '@/components/finance/usePayInstallment';
import { Icon } from '@/components/ui/Icon';
import { financeEventsStore, readyToCheck } from '@/lib/data/tables/automation';
import { dueDrafts, recurringEntriesStore, schedulesStore } from '@/lib/data/tables/recurring';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { endOfMonth, formatDate, todayISO } from '@/lib/date';
import { formatMoney, formatSignedMoney } from '@/lib/format';
import { getPeriod, type PeriodType } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import {
  transactionsStore, accountsStore, assetsStore, debtsStore, budgetsStore, balances, cashflow, spendingByCategory, categoryLabel,
  budgetPeriodOf, budgetPeriodFor, budgetPace, budgetSummary, budgetTitle, previousRange, dailySpending, dueDebts, isArchivedAccount,
  type Debt, type Transaction, suggestedInstallment,
} from '@/lib/data/tables/money';

const PERIODS = ['week', 'month', 'quarter', 'year'] as const;
type OverviewPeriod = (typeof PERIODS)[number];

export default function FinanceOverviewPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const txs = useTable(transactionsStore);
  // Automatic transactions waiting for a look: one calm row, only when there are some.
  const events = useTable(financeEventsStore);
  const toCheck = events.items.filter(readyToCheck).length;
  const assets = useTable(assetsStore);
  const debts = useTable(debtsStore);
  const schedules = useTable(schedulesStore);
  const recurringEntries = useTable(recurringEntriesStore);
  const recurring = recurringEntries.status === 'ready' ? dueDrafts(schedules.items, recurringEntries.items, debts.items, today).length : 0;
  const budgets = useTable(budgetsStore);
  const accounts = useAccounts();
  const pay = usePayInstallment();
  const [type, setType] = usePersistentState<OverviewPeriod>('finance:period', 'month', PERIODS);
  const [anchor, setAnchor] = useState(today);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [paying, setPaying] = useState<Debt | null>(null);

  const range = getPeriod(type, anchor, locale);
  const prev = previousRange(type, anchor, locale);
  const bal = useMemo(() => balances(accounts.all, txs.items), [accounts.all, txs.items]);
  const assetTotal = assets.items.reduce((s, a) => s + (Number(a.value) || 0), 0);
  const debtTotal = debts.items.reduce((s, d) => s + (Number(d.remaining_amount) || 0), 0);
  const flow = cashflow(txs.items, range.start, range.end);
  const prevFlow = cashflow(txs.items, prev.start, prev.end);

  // Budgets that belong to the shown period (monthly for a month …); a quarter has none.
  const matching = useMemo(() => {
    const bp = budgetPeriodFor(type);
    return new Map(budgets.items.filter((b) => bp && budgetPeriodOf(b) === bp).map((b) => [b.category, Number(b.limit_amount) || 0]));
  }, [budgets.items, type]);

  const { rows, pace, budget } = useMemo(() => {
    const span = { start: range.start, end: range.end };
    const now = spendingByCategory(txs.items, range.start, range.end);
    const before = new Map(spendingByCategory(txs.items, prev.start, prev.end));
    const r: CategoryRow[] = now.map(([category, amount]) => {
      const limit = matching.get(category);
      const p = limit ? budgetPace(amount, limit, span, today) : null;
      return { category, amount, previous: before.get(category) ?? 0, limit, status: p?.status, elapsed: p?.elapsed };
    });
    const sum = budgetSummary(budgets.items, txs.items, budgetPeriodFor(type), span);
    return { rows: r, pace: sum && budgetPace(sum.spent, sum.limit, span, today), budget: sum };
  }, [txs.items, budgets.items, type, range.start, range.end, prev.start, prev.end, matching, today]);

  const daily = useMemo(() => dailySpending(txs.items, range.start, range.end), [txs.items, range.start, range.end]);
  const due = useMemo(() => dueDebts(debts.items, endOfMonth(today)), [debts.items, today]);
  const dueTotal = due.reduce((s, d) => s + (suggestedInstallment(d) ?? 0), 0);
  const recent = [...txs.items].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 5);
  const shownAccounts = bal.rows.filter((r) => !isArchivedAccount(r.account) || r.balance !== 0).sort((a, b) => b.balance - a.balance);

  const failed = [txs, accounts.state].find((s) => s.status === 'error');
  const loading = txs.status !== 'ready' || accounts.state.status !== 'ready';
  const wealthReady = assets.status === 'ready' && debts.status === 'ready';

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_finance')} actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>{t('fin_add_tx')}</Button>} />
      <FinanceNav />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => { void transactionsStore.reload(); void accountsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={6} label={t('ui_loading')} />
      ) : accounts.all.length === 0 && txs.items.length === 0 ? (
        <EmptyState
          icon="wallet"
          title={t('fin_empty')}
          description={t('fin_empty_hint')}
          action={{ label: t('fin_add_account'), href: '/finance/accounts', icon: 'plus' }}
        />
      ) : (
        <>
          {toCheck > 0 && (
            <Link
              href="/finance/automation"
              className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border bg-surface px-4 py-2 text-sm text-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span>{t('fin_auto_inbox_row', { count: toCheck })}</span>
              <Icon name="inbox" size={16} className="shrink-0 text-fg-muted" />
            </Link>
          )}
          {recurring > 0 && (
            <Link
              href="/finance/recurring"
              className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border bg-surface px-4 py-2 text-sm text-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span>{t('home_alert_recurring', { count: recurring })}</span>
              <Icon name="repeat" size={16} className="shrink-0 text-fg-muted" />
            </Link>
          )}
          <PeriodNavigator types={[...PERIODS]} type={type} anchor={anchor} onChange={(ty: PeriodType, a) => { setType(ty as OverviewPeriod); setAnchor(a); }} />

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <LeftToSpendHero
              className="col-span-2"
              title={budget ? budgetTitle(budget, t) : undefined}
              pace={budgets.status === 'ready' ? pace : null}
              net={flow.income - flow.expense}
              periodShort={range.short}
              budgetHref={budgets.status === 'ready' && budgetPeriodFor(type) ? '/finance/budget' : undefined}
            />

            <Card href="/finance/transactions" className="flex min-w-0 flex-col">
              <p className="text-sm text-fg-muted">{t('fin_expense_in', { period: range.short })}</p>
              <p className="mt-2 font-display text-h1 font-light tabular-nums text-fg"><MoneyValue value={flow.expense} /></p>
              <p className="mt-1 text-caption text-fg-muted"><ChangeNote current={flow.expense} previous={prevFlow.expense} period={prev.short} /></p>
              <p className="mt-auto flex flex-wrap items-baseline justify-between gap-x-2 border-t border-border pt-3 text-sm">
                <span className="text-fg-muted">{t('fin_income')}</span>
                <span className="font-medium tabular-nums text-success"><MoneyValue value={flow.income} /></span>
              </p>
            </Card>

            <Card href="/finance/accounts" className="flex min-w-0 flex-col">
              <p className="text-sm text-fg-muted">{t('fin_cash_total')}</p>
              <p className={`mt-2 font-display text-h1 font-light tabular-nums ${bal.total < 0 ? 'text-danger' : 'text-fg'}`}><MoneyValue value={bal.total} /></p>
              <p className="mt-1 text-caption text-fg-muted">{t('fin_accounts_count', { count: shownAccounts.length })}</p>
              <p className="mt-auto flex flex-wrap items-baseline justify-between gap-x-2 border-t border-border pt-3 text-sm">
                <span className="text-fg-muted">{t('fin_net_worth')}</span>
                <span className="font-medium tabular-nums text-fg">{wealthReady ? <MoneyValue value={bal.total + assetTotal - debtTotal} /> : '–'}</span>
              </p>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-5">
            <Card as="section" className="space-y-4 lg:col-span-3" aria-labelledby="fin-where">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="fin-where" className="text-title-sm text-fg">{t('fin_where_it_went')}</h2>
                <Link href="/finance/budget" className="text-sm text-primary-text hover:underline">{t('fin_tab_budget')}</Link>
              </div>
              {rows.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('fin_no_spending')}</p>
              ) : (
                <CategoryBreakdown rows={rows} previousLabel={prev.short} />
              )}
            </Card>

            <div className="space-y-5 lg:col-span-2">
              {due.length > 0 && (
                <Card as="section" className="space-y-3" aria-labelledby="fin-due">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 id="fin-due" className="text-title-sm text-fg">{t('fin_due_title')}</h2>
                    <span className="text-sm tabular-nums text-fg-muted">{t('fin_due_total', { amount: formatMoney(dueTotal, locale) })}</span>
                  </div>
                  <DueList debts={due} today={today} onPay={setPaying} />
                </Card>
              )}

              {type === 'month' && (
                <Card as="section" className="space-y-3" aria-labelledby="fin-daily">
                  <h2 id="fin-daily" className="text-title-sm text-fg">{t('fin_daily_title')}</h2>
                  <SpendingCalendar month={range.start} start={range.start} end={range.end} daily={daily} today={today} />
                </Card>
              )}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-5">
            <Card as="section" className="space-y-3 lg:col-span-2 lg:self-start" aria-labelledby="fin-accounts">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="fin-accounts" className="text-title-sm text-fg">{t('fin_accounts_title')}</h2>
                <Link href="/finance/accounts" className="text-sm text-primary-text hover:underline">{t('fin_manage_accounts')}</Link>
              </div>
              {shownAccounts.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('fin_no_accounts')}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {shownAccounts.map((r) => (
                    <li key={r.account.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0 break-words text-fg">{r.account.name}</span>
                      <span className={r.balance < 0 ? 'tabular-nums text-danger' : 'tabular-nums text-fg'}>{formatMoney(r.balance, locale)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <section className="space-y-2 lg:col-span-3" aria-labelledby="fin-recent">
              <div className="flex items-baseline justify-between px-1">
                <h2 id="fin-recent" className="text-title-sm text-fg">{t('fin_recent')}</h2>
                <Link href="/finance/transactions" className="text-sm text-primary-text hover:underline">{t('fin_see_all')}</Link>
              </div>
              {recent.length === 0 ? (
                <EmptyState compact icon="receipt" title={t('fin_tx_empty')} action={{ label: t('fin_add_tx'), onClick: () => setAdding(true), icon: 'plus' }} />
              ) : (
                <List label={t('fin_recent')}>
                  {recent.map((x) => (
                    <ListItem
                      key={x.id}
                      title={x.title}
                      meta={`${formatDate(x.date, locale, 'dayMonth')} · ${x.type === 'transfer' ? t('fin_type_transfer') : categoryLabel(x.category, t)}`}
                      trailing={
                        <span className={x.type === 'income' ? 'text-sm font-medium tabular-nums text-success' : 'text-sm font-medium tabular-nums text-fg'}>
                          {x.type === 'transfer' ? formatMoney(Number(x.amount), locale) : formatSignedMoney(x.type === 'income' ? Number(x.amount) : -Number(x.amount), locale)}
                        </span>
                      }
                      onClick={() => setEditing(x)}
                    />
                  ))}
                </List>
              )}
            </section>
          </div>
        </>
      )}

      <TransactionSheet open={adding || editing !== null} transaction={editing} onClose={() => { setAdding(false); setEditing(null); }} />
      <PaymentSheet
        open={paying !== null}
        onClose={() => setPaying(null)}
        title={t('fin_pay_installment')}
        description={paying?.name}
        amount={paying ? suggestedInstallment(paying) : null}
        submitLabel={t('fin_pay')}
        onConfirm={(p) => (paying ? pay(paying, p.amount, p.date, p.accountId) : Promise.resolve(false))}
      />
    </div>
  );
}
