'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { MoneyValue } from '@/components/finance/MoneyValue';
import { SavingsSheet } from '@/components/finance/SavingsSheet';
import { PaymentSheet } from '@/components/finance/PaymentSheet';
import { useAccounts } from '@/components/finance/useAccounts';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { savingsStore, lifeGoalsStore, type Savings } from '@/lib/data/tables/lifeGoals';

/** Whole months from today until `date` (at least 1). */
function monthsUntil(date: string, today: string): number {
  const [y1, m1] = today.split('-').map(Number);
  const [y2, m2] = date.split('-').map(Number);
  return Math.max(1, (y2 - y1) * 12 + (m2 - m1));
}

export default function SavingsPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const savings = useTable(savingsStore);
  const goals = useTable(lifeGoalsStore);
  const accounts = useAccounts();
  const actions = useTableActions(savingsStore);
  const [editing, setEditing] = useState<Savings | null | undefined>(undefined);
  const [deposit, setDeposit] = useState<Savings | null>(null);

  const target = savings.items.reduce((s, x) => s + (Number(x.target_amount) || 0), 0);
  const saved = savings.items.reduce((s, x) => s + (Number(x.current_amount) || 0), 0);

  const addTo = async (x: Savings, amount: number) => {
    try {
      await savingsStore.update(x.id, { current_amount: (Number(x.current_amount) || 0) + amount });
      toast.success(t('sav_added', { amount: formatMoney(amount, locale) }));
      return true;
    } catch {
      toast.error(t('ui_save_failed'));
      return false;
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_finance')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing(null)}>{t('sav_add')}</Button>} />
      <FinanceNav />

      {savings.status === 'error' ? (
        <ErrorState description={savings.error?.message} onRetry={() => void savingsStore.reload()} />
      ) : savings.status !== 'ready' ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : savings.items.length === 0 ? (
        <EmptyState icon="target" title={t('sav_empty')} description={t('sav_empty_hint')} action={{ label: t('sav_add'), onClick: () => setEditing(null), icon: 'plus' }} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label={t('sav_total_saved')} value={<MoneyValue value={saved} />} tone="success" />
            <StatCard label={t('sav_total_target')} value={<MoneyValue value={target} />} hint={target ? t('sav_pct', { pct: Math.round((saved / target) * 100) }) : undefined} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {savings.items.map((x) => {
              const tgt = Number(x.target_amount) || 0;
              const cur = Number(x.current_amount) || 0;
              const left = Math.max(0, tgt - cur);
              const done = cur >= tgt && tgt > 0;
              const goal = goals.items.find((g) => g.id === x.life_goal_id);
              const account = accounts.all.find((a) => a.id === x.account_id)?.name ?? x.linked_account_name;
              const late = x.target_date && x.target_date < today && !done;
              return (
                <section key={x.id} className="min-w-0 space-y-3 rounded-lg border border-border bg-surface p-4" aria-label={x.title}>
                  <div className="flex items-start gap-2">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing(x)}>
                      <span className="block break-words font-semibold text-fg">{x.title}</span>
                      <span className="block text-sm text-fg-muted">
                        {[account, x.target_date ? t('sav_by', { date: formatDate(x.target_date, locale, 'medium') }) : null].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                    {done ? <Badge tone="success">{t('sav_done')}</Badge> : late ? <Badge tone="danger">{t('sav_late')}</Badge> : null}
                  </div>
                  <ProgressBar value={cur} max={tgt || 1} label={t('sav_progress')} detail={`${formatMoney(cur, locale)} / ${formatMoney(tgt, locale)}`} tone={done ? 'success' : 'primary'} />
                  {!done && x.target_date && x.target_date >= today && (
                    <p className="text-sm text-fg-muted">{t('sav_per_month', { amount: formatMoney(Math.ceil(left / monthsUntil(x.target_date, today)), locale) })}</p>
                  )}
                  {goal && (
                    <Link href={`/goals/${goal.id}`} className="inline-flex text-sm text-primary-text hover:underline">{t('sav_for_goal', { goal: goal.title })}</Link>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" icon="plus" onClick={() => setDeposit(x)}>{t('sav_deposit')}</Button>
                    <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditing(x)}>{t('ui_edit')}</Button>
                    <Button size="sm" variant="ghost" icon="trash" className="text-danger" onClick={() => actions.remove(x.id, t('fin_item_deleted', { name: x.title }))}>{t('ui_delete')}</Button>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      <SavingsSheet open={editing !== undefined} item={editing} onClose={() => setEditing(undefined)} />
      <PaymentSheet
        open={deposit !== null}
        onClose={() => setDeposit(null)}
        title={t('sav_deposit')}
        description={deposit ? t('sav_deposit_hint', { title: deposit.title }) : undefined}
        withAccount={false}
        submitLabel={t('sav_deposit')}
        onConfirm={(p) => (deposit ? addTo(deposit, p.amount) : Promise.resolve(false))}
      />
    </div>
  );
}
