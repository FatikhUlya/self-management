'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { MoneyValue } from '@/components/finance/MoneyValue';
import { TransactionSheet } from '@/components/finance/TransactionSheet';
import { useAccounts } from '@/components/finance/useAccounts';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatDate, todayISO } from '@/lib/date';
import { formatMoney, formatSignedMoney } from '@/lib/format';
import { getPeriod, type PeriodType } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import {
  transactionsStore, accountsStore, assetsStore, debtsStore, budgetsStore, balances, cashflow, spendingByCategory, categoryLabel,
  budgetPeriodOf, isArchivedAccount, type Transaction,
} from '@/lib/data/tables/money';

const PERIODS = ['week', 'month', 'quarter', 'year'] as const;
type OverviewPeriod = (typeof PERIODS)[number];

export default function FinanceOverviewPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const txs = useTable(transactionsStore);
  const assets = useTable(assetsStore);
  const debts = useTable(debtsStore);
  const budgets = useTable(budgetsStore);
  const accounts = useAccounts();
  const [type, setType] = usePersistentState<OverviewPeriod>('finance:period', 'month', PERIODS);
  const [anchor, setAnchor] = useState(today);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const range = getPeriod(type, anchor, locale);
  const bal = useMemo(() => balances(accounts.all, txs.items), [accounts.all, txs.items]);
  const assetTotal = assets.items.reduce((s, a) => s + (Number(a.value) || 0), 0);
  const debtTotal = debts.items.reduce((s, d) => s + (Number(d.remaining_amount) || 0), 0);
  const flow = cashflow(txs.items, range.start, range.end);
  const spending = spendingByCategory(txs.items, range.start, range.end);
  const monthly = new Map(budgets.items.filter((b) => budgetPeriodOf(b) === 'monthly').map((b) => [b.category, Number(b.limit_amount) || 0]));
  const recent = [...txs.items].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 5);
  const shownAccounts = bal.rows.filter((r) => !isArchivedAccount(r.account) || r.balance !== 0).sort((a, b) => b.balance - a.balance);

  const failed = [txs, accounts.state].find((s) => s.status === 'error');
  const loading = txs.status !== 'ready' || accounts.state.status !== 'ready';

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
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard href="/finance/accounts" label={t('fin_cash_total')} value={<MoneyValue value={bal.total} />} tone={bal.total < 0 ? 'danger' : 'default'} />
            <StatCard
              href="/finance/accounts"
              label={t('fin_net_worth')}
              value={assets.status === 'ready' && debts.status === 'ready' ? <MoneyValue value={bal.total + assetTotal - debtTotal} /> : '–'}
              hint={t('fin_net_worth_hint')}
            />
            <StatCard href="/finance/transactions" label={t('fin_income_in', { period: range.short })} value={<MoneyValue value={flow.income} />} tone="success" />
            <StatCard href="/finance/transactions" label={t('fin_expense_in', { period: range.short })} value={<MoneyValue value={flow.expense} />} hint={t('fin_net_hint', { net: formatSignedMoney(flow.income - flow.expense, locale) })} />
          </div>

          <PeriodNavigator types={[...PERIODS]} type={type} anchor={anchor} onChange={(ty: PeriodType, a) => { setType(ty as OverviewPeriod); setAnchor(a); }} />

          <div className="grid gap-5 lg:grid-cols-2">
            <Card as="section" className="space-y-3" aria-labelledby="fin-spending">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="fin-spending" className="text-base font-semibold text-fg">{t('fin_spending_by_category')}</h2>
                <Link href="/finance/budget" className="text-sm text-primary-text hover:underline">{t('fin_tab_budget')}</Link>
              </div>
              {spending.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('fin_no_spending')}</p>
              ) : (
                <div className="space-y-3">
                  {spending.map(([cat, amount]) => {
                    const limit = type === 'month' ? monthly.get(cat) : undefined;
                    return (
                      <ProgressBar
                        key={cat}
                        label={categoryLabel(cat, t)}
                        value={amount}
                        max={limit || spending[0][1]}
                        detail={limit ? t('fin_of_budget', { spent: formatMoney(amount, locale), limit: formatMoney(limit, locale) }) : formatMoney(amount, locale)}
                        tone={limit && amount > limit ? 'danger' : limit && amount > limit * 0.8 ? 'warning' : 'primary'}
                      />
                    );
                  })}
                </div>
              )}
            </Card>

            <Card as="section" className="space-y-3" aria-labelledby="fin-accounts">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="fin-accounts" className="text-base font-semibold text-fg">{t('fin_accounts_title')}</h2>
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
          </div>

          <section className="space-y-2" aria-labelledby="fin-recent">
            <div className="flex items-baseline justify-between px-1">
              <h2 id="fin-recent" className="text-base font-semibold text-fg">{t('fin_recent')}</h2>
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
                    meta={`${formatDate(x.date, locale, 'medium')} · ${x.type === 'transfer' ? t('fin_type_transfer') : categoryLabel(x.category, t)}`}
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
        </>
      )}

      <TransactionSheet open={adding || editing !== null} transaction={editing} onClose={() => { setAdding(false); setEditing(null); }} />
    </div>
  );
}
