'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { MoneyValue } from '@/components/finance/MoneyValue';
import { TransactionSheet } from '@/components/finance/TransactionSheet';
import { useAccounts } from '@/components/finance/useAccounts';
import { financeEventsStore } from '@/lib/data/tables/automation';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatDate, todayISO } from '@/lib/date';
import { formatMoney, formatSignedMoney } from '@/lib/format';
import { getPeriod, type PeriodType } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  transactionsStore, accountIdOf, beforeOpening, categoryLabel, cashflow, RECURRING_LABEL, TX_TYPE_LABEL,
  type Transaction, type TxType, type RecurringInterval,
} from '@/lib/data/tables/money';

type TypeFilter = 'all' | TxType;
const TYPE_FILTERS: TypeFilter[] = ['all', 'expense', 'income', 'transfer'];
const PERIODS = ['week', 'month', 'year'] as const;
type ListPeriod = (typeof PERIODS)[number];

export default function TransactionsPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const txs = useTable(transactionsStore);
  // Rows written by automatic recording. Only a badge: if the table is not there yet (migration 032), nothing changes.
  const events = useTable(financeEventsStore);
  const autoTx = useMemo(() => new Set(events.items.filter((e) => e.transaction_id && e.channel !== 'manual').map((e) => e.transaction_id)), [events.items]);
  const actions = useTableActions(transactionsStore);
  const accounts = useAccounts();
  const [typeFilter, setTypeFilter] = usePersistentState<TypeFilter>('finance:tx:type', 'all', TYPE_FILTERS);
  const [periodType, setPeriodType] = usePersistentState<ListPeriod>('finance:tx:period', 'month', PERIODS);
  const [anchor, setAnchor] = useState(today);
  const [account, setAccount] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [adding, setAdding] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  // /finance/transactions?new=1 (old "Catat transaksi" page) opens the form.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new')) {
      setAdding(true);
      window.history.replaceState(null, '', '/finance/transactions');
    }
  }, []);

  const range = getPeriod(periodType, anchor, locale);
  const accountName = (id: string | null) => accounts.all.find((a) => a.id === id)?.name ?? t('fin_no_account');
  const inPeriod = useMemo(() => txs.items.filter((x) => x.date >= range.start && x.date <= range.end), [txs.items, range.start, range.end]);
  const categories = useMemo(() => Array.from(new Set(inPeriod.map((x) => x.category))).filter((c) => c && c !== 'Transfer').sort(), [inPeriod]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inPeriod
      .filter((x) => typeFilter === 'all' || x.type === typeFilter)
      .filter((x) => !account || accountIdOf(x, accounts.all) === account || x.to_account_id === account)
      .filter((x) => !category || x.category === category)
      .filter((x) => !q || [x.title, x.notes, categoryLabel(x.category, t)].some((s) => (s ?? '').toLowerCase().includes(q)))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  }, [inPeriod, typeFilter, account, category, query, accounts.all, t]);
  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const x of shown) map.set(x.date, [...(map.get(x.date) ?? []), x]);
    return Array.from(map.entries());
  }, [shown]);
  const flow = cashflow(shown, range.start, range.end);

  const signed = (x: Transaction) => (x.type === 'income' ? Number(x.amount) : x.type === 'expense' ? -Number(x.amount) : 0);
  const amountText = (x: Transaction) => (x.type === 'transfer' ? formatMoney(Number(x.amount), locale) : formatSignedMoney(signed(x), locale));
  const activeFilters = [typeFilter !== 'all', account, category].filter(Boolean).length;
  const filtered = activeFilters > 0 || query.trim();

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_finance')} actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>{t('fin_add_tx')}</Button>} />
      <FinanceNav />
      <PeriodNavigator types={[...PERIODS]} type={periodType} anchor={anchor} onChange={(ty: PeriodType, a) => { setPeriodType(ty as ListPeriod); setAnchor(a); }} />

      {txs.status === 'error' ? (
        <ErrorState description={txs.error?.message} onRetry={() => void transactionsStore.reload()} />
      ) : txs.status !== 'ready' ? (
        <SkeletonList rows={6} label={t('ui_loading')} />
      ) : (
        <>
          <Card as="section" padding="sm" className="grid grid-cols-3 divide-x divide-border" aria-label={t('fin_cashflow')}>
            {[
              { label: t('fin_income'), node: <MoneyValue value={flow.income} />, tone: 'text-success' },
              { label: t('fin_expense'), node: <MoneyValue value={flow.expense} />, tone: 'text-fg' },
              { label: t('fin_net'), node: <MoneyValue signed value={flow.income - flow.expense} />, tone: flow.income - flow.expense < 0 ? 'text-danger' : 'text-fg' },
            ].map((x) => (
              <div key={x.label} className="min-w-0 px-2 text-center sm:px-4">
                <p className="truncate text-caption text-fg-muted">{x.label}</p>
                <p className={`mt-1 whitespace-nowrap font-display text-title font-light tabular-nums ${x.tone}`}>{x.node}</p>
              </div>
            ))}
          </Card>

          <div className="space-y-3">
            <div className="flex gap-2">
              <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('fin_search')} className="flex-1" />
              <Button
                variant={activeFilters > 0 ? 'primary' : 'secondary'}
                icon="filter"
                aria-expanded={showFilters}
                aria-controls="tx-filters"
                onClick={() => setShowFilters((v) => !v)}
              >
                {activeFilters > 0 ? t('fin_filter_count', { count: activeFilters }) : t('fin_filter')}
              </Button>
            </div>
            {showFilters && (
              <div id="tx-filters" className="space-y-3 rounded-xl bg-surface p-3 shadow-sm">
                <SegmentedControl label={t('fin_type')} value={typeFilter} onChange={setTypeFilter} options={TYPE_FILTERS.map((f) => ({ value: f, label: f === 'all' ? t('ui_all') : t(TX_TYPE_LABEL[f]) }))} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select aria-label={t('fin_account')} value={account} onChange={(e) => setAccount(e.target.value)} options={[{ value: '', label: t('fin_all_accounts') }, ...accounts.all.map((a) => ({ value: a.id, label: a.name }))]} />
                  <Select aria-label={t('fin_category')} value={category} onChange={(e) => setCategory(e.target.value)} options={[{ value: '', label: t('fin_all_categories') }, ...categories.map((c) => ({ value: c, label: categoryLabel(c, t) }))]} />
                </div>
                {activeFilters > 0 && (
                  <Button size="sm" variant="ghost" icon="x" onClick={() => { setTypeFilter('all'); setAccount(''); setCategory(''); }}>{t('fin_filter_clear')}</Button>
                )}
              </div>
            )}
          </div>

          {shown.length === 0 ? (
            filtered ? (
              <EmptyState icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
            ) : (
              <EmptyState icon="receipt" title={t('fin_tx_empty')} description={t('fin_tx_empty_hint')} action={{ label: t('fin_add_tx'), onClick: () => setAdding(true), icon: 'plus' }} />
            )
          ) : (
            <div className="space-y-5">
              {groups.map(([date, list]) => {
                const net = list.reduce((s, x) => s + signed(x), 0);
                return (
                  <ListSection key={date} title={formatDate(date, locale, 'long')} meta={formatSignedMoney(net, locale)}>
                    <List label={formatDate(date, locale, 'long')}>
                      {list.map((x) => {
                        const from = accountIdOf(x, accounts.all);
                        const acc = accounts.all.find((a) => a.id === from);
                        return (
                          <ListItem
                            key={x.id}
                            title={x.title}
                            meta={[
                              x.type === 'transfer'
                                ? <span key="a">{t('fin_from_to', { from: accountName(from), to: accountName(x.to_account_id) })}</span>
                                : <span key="a">{categoryLabel(x.category, t)} · {accountName(from)}</span>,
                              x.is_recurring && x.recurring_interval ? <Badge key="r">{t(RECURRING_LABEL[x.recurring_interval as RecurringInterval] ?? 'fin_recurring')}</Badge> : null,
                              beforeOpening(x.date, acc) ? <Badge key="o" tone="warning">{t('fin_pre_opening')}</Badge> : null,
                              autoTx.has(x.id) ? <Badge key="auto">{t('fin_auto_badge')}</Badge> : null,
                            ].filter(Boolean)}
                            trailing={
                              <span className={x.type === 'income' ? 'text-sm font-medium tabular-nums text-success' : 'text-sm font-medium tabular-nums text-fg'}>
                                {amountText(x)}
                              </span>
                            }
                            onClick={() => setEditing(x)}
                            actions={[
                              { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(x) },
                              { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => actions.remove(x.id, t('fin_tx_deleted', { title: x.title })) },
                            ]}
                          />
                        );
                      })}
                    </List>
                  </ListSection>
                );
              })}
            </div>
          )}
        </>
      )}

      <TransactionSheet open={adding || editing !== null} transaction={editing} onClose={() => { setAdding(false); setEditing(null); }} />
    </div>
  );
}
