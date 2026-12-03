'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { Menu } from '@/components/ui/Menu';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { MoneyValue } from '@/components/finance/MoneyValue';
import { BudgetSheet } from '@/components/finance/BudgetSheet';
import { useI18n } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { getPeriod } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  budgetsStore, transactionsStore, budgetRange, budgetPeriodOf, categoryLabel, spendingByCategory, BUDGET_PERIODS, BUDGET_PERIOD_LABEL,
  type Budget,
} from '@/lib/data/tables/money';

export default function BudgetPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const budgets = useTable(budgetsStore);
  const txs = useTable(transactionsStore);
  const actions = useTableActions(budgetsStore);
  const [anchor, setAnchor] = useState(today);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  const month = getPeriod('month', anchor, locale);
  const spentIn = (b: Budget) => {
    const r = budgetRange(b, anchor);
    return txs.items.filter((x) => x.type === 'expense' && x.category === b.category && x.date >= r.start && x.date <= r.end).reduce((s, x) => s + (Number(x.amount) || 0), 0);
  };
  const sorted = useMemo(
    () => [...budgets.items].sort((a, b) => BUDGET_PERIODS.indexOf(budgetPeriodOf(a)) - BUDGET_PERIODS.indexOf(budgetPeriodOf(b)) || categoryLabel(a.category, t).localeCompare(categoryLabel(b.category, t))),
    [budgets.items, t],
  );
  const monthly = sorted.filter((b) => budgetPeriodOf(b) === 'monthly');
  const monthLimit = monthly.reduce((s, b) => s + (Number(b.limit_amount) || 0), 0);
  const monthSpent = monthly.reduce((s, b) => s + spentIn(b), 0);
  const unbudgeted = spendingByCategory(txs.items, month.start, month.end).filter(([c]) => !budgets.items.some((b) => b.category === c));

  const failed = budgets.status === 'error' ? budgets.error : txs.status === 'error' ? txs.error : null;
  const loading = budgets.status !== 'ready' || txs.status !== 'ready';

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_finance')} actions={<Button variant="primary" icon="plus" onClick={() => setAdding('')}>{t('fin_add_budget')}</Button>} />
      <FinanceNav />
      <PeriodNavigator types={['month']} type="month" anchor={anchor} onChange={(_, a) => setAnchor(a)} />

      {failed ? (
        <ErrorState description={failed.message} onRetry={() => { void budgetsStore.reload(); void transactionsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : sorted.length === 0 && unbudgeted.length === 0 ? (
        <EmptyState icon="barChart" title={t('fin_budget_empty')} description={t('fin_budget_empty_hint')} action={{ label: t('fin_add_budget'), onClick: () => setAdding(''), icon: 'plus' }} />
      ) : (
        <>
          {monthly.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <StatCard label={t('fin_budget_month_total')} value={<MoneyValue value={monthLimit} />} />
              <StatCard
                label={t('fin_budget_month_left')}
                value={<MoneyValue value={monthLimit - monthSpent} />}
                tone={monthSpent > monthLimit ? 'danger' : monthSpent > monthLimit * 0.8 ? 'warning' : 'success'}
                hint={t('fin_budget_spent', { spent: formatMoney(monthSpent, locale) })}
              />
            </div>
          )}

          {sorted.length > 0 && (
            <Card as="section" className="space-y-4" aria-labelledby="budget-list">
              <h2 id="budget-list" className="text-base font-semibold text-fg">{t('fin_budget_list')}</h2>
              {sorted.map((b) => {
                const spent = spentIn(b);
                const limit = Number(b.limit_amount) || 0;
                const over = spent > limit;
                return (
                  <div key={b.id} className="flex items-start gap-2">
                    <button type="button" className="min-w-0 flex-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => setEditing(b)}>
                      <ProgressBar
                        label={categoryLabel(b.category, t)}
                        value={spent}
                        max={limit || 1}
                        detail={t('fin_of_budget', { spent: formatMoney(spent, locale), limit: formatMoney(limit, locale) })}
                        tone={over ? 'danger' : spent > limit * 0.8 ? 'warning' : 'primary'}
                      />
                      <span className="mt-1 flex flex-wrap gap-2 text-caption text-fg-muted">
                        <Badge>{t(BUDGET_PERIOD_LABEL[budgetPeriodOf(b)])}</Badge>
                        {over ? t('fin_over_by', { amount: formatMoney(spent - limit, locale) }) : t('fin_left', { amount: formatMoney(limit - spent, locale) })}
                      </span>
                    </button>
                    <Menu
                      actions={[
                        { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(b) },
                        { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => actions.remove(b.id, t('fin_budget_deleted', { category: categoryLabel(b.category, t) })) },
                      ]}
                    />
                  </div>
                );
              })}
            </Card>
          )}

          {unbudgeted.length > 0 && (
            <Card as="section" className="space-y-2" aria-labelledby="budget-none">
              <h2 id="budget-none" className="text-base font-semibold text-fg">{t('fin_unbudgeted')}</h2>
              <p className="text-sm text-fg-muted">{t('fin_unbudgeted_hint', { month: month.label })}</p>
              <ul className="divide-y divide-border">
                {unbudgeted.map(([cat, amount]) => (
                  <li key={cat} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-sm text-fg">{categoryLabel(cat, t)}</span>
                    <span className="ml-auto text-sm tabular-nums text-fg-muted">{formatMoney(amount, locale)}</span>
                    <Button size="sm" variant="ghost" onClick={() => setAdding(cat)}>{t('fin_set_budget')}</Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <BudgetSheet open={adding !== null || editing !== null} budget={editing} category={adding || undefined} onClose={() => { setAdding(null); setEditing(null); }} />
    </div>
  );
}
