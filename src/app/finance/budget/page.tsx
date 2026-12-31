'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { Menu } from '@/components/ui/Menu';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { LeftToSpendHero } from '@/components/finance/LeftToSpendHero';
import { BudgetSheet } from '@/components/finance/BudgetSheet';
import { useI18n } from '@/lib/i18n/context';
import type { TranslationKey } from '@/lib/i18n/id';
import { todayISO } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { getPeriod } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  budgetsStore, transactionsStore, budgetRange, budgetPeriodOf, budgetPace, budgetSummary, budgetTitle, cashflow, categoryLabel, spendingByCategory, BUDGET_PERIODS, BUDGET_PERIOD_LABEL,
  type Budget, type PaceStatus,
} from '@/lib/data/tables/money';

const PACE_TONE: Record<PaceStatus, 'primary' | 'warning' | 'danger'> = { on_track: 'primary', fast: 'warning', over: 'danger' };
const PACE_LABEL: Record<PaceStatus, TranslationKey> = { on_track: 'fin_pace_on_track', fast: 'fin_pace_fast', over: 'fin_pace_over' };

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
  const monthly = budgetSummary(budgets.items, txs.items, 'monthly', month);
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
          {monthly && (
            <LeftToSpendHero title={budgetTitle(monthly, t)} pace={budgetPace(monthly.spent, monthly.limit, month, today)} net={0} periodShort={month.short} />
          )}
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 px-1 text-sm text-fg-muted">
            <span>{t('fin_all_spending', { period: month.short })}</span>
            <span className="font-medium tabular-nums text-fg">{formatMoney(cashflow(txs.items, month.start, month.end).expense, locale)}</span>
          </p>

          {sorted.length > 0 && (
            <Card as="section" className="space-y-5" aria-labelledby="budget-list">
              <div className="space-y-1">
                <h2 id="budget-list" className="text-title-sm text-fg">{t('fin_budget_list')}</h2>
                <p className="text-caption text-fg-muted">{t('fin_pace_marker')}</p>
              </div>
              {BUDGET_PERIODS.map((period) => {
                const list = sorted.filter((b) => budgetPeriodOf(b) === period);
                if (list.length === 0) return null;
                return (
                  <div key={period} className="space-y-4">
                    <h3 className="text-caption font-medium text-fg-muted">{t(BUDGET_PERIOD_LABEL[period])}</h3>
                    {list.map((b) => {
                      const limit = Number(b.limit_amount) || 0;
                      const p = budgetPace(spentIn(b), limit, budgetRange(b, anchor), today);
                      const label = categoryLabel(b.category, t);
                      return (
                        <div key={b.id} className="flex items-start gap-2">
                          <button type="button" className="min-w-0 flex-1 space-y-1.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => setEditing(b)}>
                            <span className="flex items-baseline justify-between gap-3 text-sm">
                              <span className="min-w-0 break-words text-fg">{label}</span>
                              <span className={`shrink-0 font-medium tabular-nums ${p.left < 0 ? 'text-danger' : 'text-fg'}`}>
                                {p.left < 0 ? t('fin_over_by', { amount: formatMoney(-p.left, locale) }) : t('fin_left', { amount: formatMoney(p.left, locale) })}
                              </span>
                            </span>
                            <span className="relative block">
                              <ProgressBar hideLabel label={label} value={p.spent} max={limit || 1} tone={PACE_TONE[p.status]} />
                              {p.current && p.elapsed < 1 && (
                                <span aria-hidden="true" className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-fg" style={{ left: `${p.elapsed * 100}%` }} />
                              )}
                            </span>
                            <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-caption text-fg-muted">
                              <span className="tabular-nums">{t('fin_of_budget', { spent: formatMoney(p.spent, locale), limit: formatMoney(limit, locale) })}</span>
                              {p.current && (
                                <span className="tabular-nums">
                                  <span className={p.status === 'on_track' ? undefined : p.status === 'over' ? 'text-danger' : 'text-warning'}>{t(PACE_LABEL[p.status])}</span>
                                  {p.perDay !== null ? ` · ${t('fin_per_day', { amount: formatMoney(p.perDay, locale) })}` : ''}
                                </span>
                              )}
                            </span>
                          </button>
                          <Menu
                            actions={[
                              { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(b) },
                              { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => actions.remove(b.id, t('fin_budget_deleted', { category: label })) },
                            ]}
                          />
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </Card>
          )}

          {unbudgeted.length > 0 && (
            <Card as="section" className="space-y-2" aria-labelledby="budget-none">
              <h2 id="budget-none" className="text-base font-medium text-fg">{t('fin_unbudgeted')}</h2>
              <p className="text-sm text-fg-muted">{t('fin_unbudgeted_hint', { month: month.label })}</p>
              <ul className="divide-y divide-border">
                {unbudgeted.map(([cat, amount]) => (
                  <li key={cat} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm text-fg">{categoryLabel(cat, t)}</span>
                      <span className="block text-caption tabular-nums text-fg-muted">{formatMoney(amount, locale)}</span>
                    </span>
                    <Button size="sm" variant="secondary" icon="plus" onClick={() => setAdding(cat)}>{t('fin_set_budget')}</Button>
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
