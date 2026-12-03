'use client';

import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  budgetsStore, transactionsStore, categoriesFor, categoryLabel, budgetPeriodOf, BUDGET_PERIODS, BUDGET_PERIOD_LABEL,
  type Budget, type BudgetPeriod,
} from '@/lib/data/tables/money';

interface BudgetSheetProps {
  open: boolean;
  onClose: () => void;
  budget?: Budget | null;
  /** Category to start with (from "set a budget" on a category). */
  category?: string;
}

export function BudgetSheet({ open, onClose, budget, category: initialCategory }: BudgetSheetProps) {
  const t = useT();
  const actions = useTableActions(budgetsStore);
  const budgets = useTable(budgetsStore);
  const txs = useTable(transactionsStore);
  const [category, setCategory] = useState('');
  const [period, setPeriod] = useState<BudgetPeriod>('monthly');
  const [limit, setLimit] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCategory(budget?.category ?? initialCategory ?? categoriesFor('expense')[0]);
    setPeriod(budget ? budgetPeriodOf(budget) : 'monthly');
    setLimit(budget ? Number(budget.limit_amount) : null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, budget?.id]);

  const used = txs.items.filter((x) => x.type === 'expense').map((x) => x.category);
  const cats = categoriesFor('expense', used);
  if (category && !cats.includes(category)) cats.push(category);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limit || limit <= 0) {
      setError(t('fin_amount_required'));
      return;
    }
    setSaving(true);
    // One budget per category and period: saving onto an existing one updates it.
    const same = budgets.items.find((b) => b.id !== budget?.id && b.category === category && budgetPeriodOf(b) === period);
    const values = { category, period, limit_amount: limit };
    let ok: boolean;
    if (same) {
      ok = await actions.update(same.id, values);
      if (ok && budget) actions.remove(budget.id);
    } else {
      ok = budget ? await actions.update(budget.id, values) : Boolean(await actions.add(values));
    }
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={budget ? t('fin_edit_budget') : t('fin_add_budget')}
      onSubmit={submit}
      footer={
        <>
          {budget && (
            <Button
              type="button"
              variant="ghost"
              icon="trash"
              className="mr-auto text-danger"
              onClick={() => {
                actions.remove(budget.id, t('fin_budget_deleted', { category: categoryLabel(budget.category, t) }));
                onClose();
              }}
            >
              {t('ui_delete')}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('fin_category')}>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} options={cats.map((c) => ({ value: c, label: categoryLabel(c, t) }))} />
        </Field>
        <SegmentedControl fullWidth label={t('fin_budget_period')} value={period} onChange={setPeriod} options={BUDGET_PERIODS.map((p) => ({ value: p, label: t(BUDGET_PERIOD_LABEL[p]) }))} />
        <Field label={t('fin_budget_limit')} required error={error}>
          <MoneyInput value={limit} onValueChange={setLimit} />
        </Field>
      </div>
    </Sheet>
  );
}
