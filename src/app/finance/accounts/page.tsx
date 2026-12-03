'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { MoneyValue } from '@/components/finance/MoneyValue';
import { AccountSheet } from '@/components/finance/AccountSheet';
import { AssetSheet, DebtSheet } from '@/components/finance/WealthSheets';
import { PaymentSheet } from '@/components/finance/PaymentSheet';
import { useAccounts } from '@/components/finance/useAccounts';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  transactionsStore, accountsStore, assetsStore, debtsStore, balances, addTransaction, afterInstallment, isArchivedAccount,
  ASSET_CATEGORY_KEY, type Account, type Asset, type Debt,
} from '@/lib/data/tables/money';

export default function AccountsPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const txs = useTable(transactionsStore);
  const assets = useTable(assetsStore);
  const debts = useTable(debtsStore);
  const accounts = useAccounts();
  const assetActions = useTableActions(assetsStore);
  const debtActions = useTableActions(debtsStore);
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [asset, setAsset] = useState<Asset | null | undefined>(undefined);
  const [debt, setDebt] = useState<Debt | null | undefined>(undefined);
  const [paying, setPaying] = useState<Debt | null>(null);

  const bal = useMemo(() => balances(accounts.all, txs.items), [accounts.all, txs.items]);
  const balanceOf = (a: Account) => bal.rows.find((r) => r.account.id === a.id);
  const assetTotal = assets.items.reduce((s, a) => s + (Number(a.value) || 0), 0);
  const debtTotal = debts.items.reduce((s, d) => s + (Number(d.remaining_amount) || 0), 0);
  const archived = accounts.all.filter(isArchivedAccount);

  const pay = async (d: Debt, amount: number, date: string, accountId: string | null) => {
    try {
      await addTransaction(
        { type: 'expense', title: t('fin_installment_title', { name: d.name }), amount, date, category: 'Tagihan & Utilitas', accountId, toAccountId: null, notes: '', recurring: null, fee: 0 },
        accountsStore.getSnapshot().items,
        '',
      );
      await debtsStore.update(d.id, afterInstallment(d, amount));
      toast.success(t('fin_installment_paid'));
      return true;
    } catch {
      toast.error(t('ui_save_failed'));
      return false;
    }
  };

  const accountRow = (a: Account) => {
    const r = balanceOf(a);
    return (
      <ListItem
        key={a.id}
        title={a.name}
        meta={[
          a.opening_date
            ? <span key="o">{t('fin_opening_as_of', { amount: formatMoney(Number(a.opening_balance) || 0, locale), date: formatDate(a.opening_date, locale, 'medium') })}</span>
            : <span key="o">{t('fin_opening_none')}</span>,
          r && r.preOpening > 0 ? <Badge key="p" tone="warning">{t('fin_pre_opening_count', { count: r.preOpening })}</Badge> : null,
        ].filter(Boolean)}
        trailing={<span className={(r?.balance ?? 0) < 0 ? 'text-sm font-medium tabular-nums text-danger' : 'text-sm font-medium tabular-nums text-fg'}>{formatMoney(r?.balance ?? 0, locale)}</span>}
        onClick={() => setAccount(a)}
      />
    );
  };

  const failed = [txs, accounts.state, assets, debts].find((s) => s.status === 'error');
  const loading = [txs, accounts.state, assets, debts].some((s) => s.status !== 'ready');

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_finance')} actions={<Button variant="primary" icon="plus" onClick={() => setAccount(null)}>{t('fin_add_account')}</Button>} />
      <FinanceNav />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => { void accountsStore.reload(); void transactionsStore.reload(); void assetsStore.reload(); void debtsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={6} label={t('ui_loading')} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label={t('fin_cash_total')} value={<MoneyValue value={bal.total} />} tone={bal.total < 0 ? 'danger' : 'default'} />
            <StatCard label={t('fin_assets')} value={<MoneyValue value={assetTotal} />} />
            <StatCard label={t('fin_debts')} value={<MoneyValue value={debtTotal} />} tone={debtTotal > 0 ? 'warning' : 'default'} />
            <StatCard label={t('fin_net_worth')} value={<MoneyValue value={bal.total + assetTotal - debtTotal} />} hint={t('fin_net_worth_hint')} />
          </div>

          <ListSection title={t('fin_accounts_title')} meta={<Button size="sm" variant="ghost" icon="plus" onClick={() => setAccount(null)}>{t('fin_add_account')}</Button>}>
            {accounts.active.length === 0 ? (
              <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('fin_no_accounts')}</p>
            ) : (
              <List label={t('fin_accounts_title')}>{accounts.active.map(accountRow)}</List>
            )}
            {archived.length > 0 && (
              <details className="rounded-md border border-border bg-surface">
                <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-fg-muted">{t('fin_archived_accounts', { count: archived.length })}</summary>
                <div className="border-t border-border p-2">
                  <List label={t('fin_archived_accounts', { count: archived.length })}>{archived.map(accountRow)}</List>
                </div>
              </details>
            )}
          </ListSection>

          <ListSection title={t('fin_assets')} meta={<Button size="sm" variant="ghost" icon="plus" onClick={() => setAsset(null)}>{t('fin_add_asset')}</Button>}>
            {assets.items.length === 0 ? (
              <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('fin_assets_empty')}</p>
            ) : (
              <List label={t('fin_assets')}>
                {assets.items.map((a) => (
                  <ListItem
                    key={a.id}
                    title={a.name}
                    meta={ASSET_CATEGORY_KEY[a.category] ? t(ASSET_CATEGORY_KEY[a.category]) : a.category}
                    trailing={<span className="text-sm font-medium tabular-nums text-fg">{formatMoney(Number(a.value) || 0, locale)}</span>}
                    onClick={() => setAsset(a)}
                    actions={[
                      { label: t('ui_edit'), icon: 'edit', onSelect: () => setAsset(a) },
                      { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => assetActions.remove(a.id, t('fin_item_deleted', { name: a.name })) },
                    ]}
                  />
                ))}
              </List>
            )}
          </ListSection>

          <ListSection title={t('fin_debts')} meta={<Button size="sm" variant="ghost" icon="plus" onClick={() => setDebt(null)}>{t('fin_add_debt')}</Button>}>
            {debts.items.length === 0 ? (
              <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('fin_debts_empty')}</p>
            ) : (
              <div className="space-y-3">
                {debts.items.map((d) => {
                  const total = Number(d.total_amount) || 0;
                  const left = Number(d.remaining_amount) || 0;
                  const late = d.next_due_date && d.next_due_date < today && left > 0;
                  return (
                    <div key={d.id} className="space-y-3 rounded-lg border border-border bg-surface p-4">
                      <div className="flex items-start gap-3">
                        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDebt(d)}>
                          <span className="block break-words font-medium text-fg">{d.name}</span>
                          <span className="block text-sm text-fg-muted">
                            {left > 0 ? t('fin_debt_left', { amount: formatMoney(left, locale) }) : t('fin_debt_paid_off')}
                            {d.next_due_date && left > 0 ? ` · ${t('fin_debt_next', { date: formatDate(d.next_due_date, locale, 'medium') })}` : ''}
                          </span>
                        </button>
                        {late && <Badge tone="danger">{t('fin_debt_late')}</Badge>}
                      </div>
                      <ProgressBar value={total - left} max={total || 1} label={t('fin_debt_progress')} detail={`${formatMoney(total - left, locale)} / ${formatMoney(total, locale)}`} tone={left === 0 ? 'success' : 'primary'} />
                      <div className="flex flex-wrap gap-2">
                        {left > 0 && (
                          <Button size="sm" variant="secondary" icon="wallet" onClick={() => setPaying(d)}>
                            {t('fin_pay_installment')}
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" icon="edit" onClick={() => setDebt(d)}>{t('ui_edit')}</Button>
                        <Button size="sm" variant="ghost" icon="trash" className="text-danger" onClick={() => debtActions.remove(d.id, t('fin_item_deleted', { name: d.name }))}>{t('ui_delete')}</Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ListSection>
        </>
      )}

      <AccountSheet open={account !== undefined} account={account} onClose={() => setAccount(undefined)} />
      <AssetSheet open={asset !== undefined} item={asset} onClose={() => setAsset(undefined)} />
      <DebtSheet open={debt !== undefined} item={debt} onClose={() => setDebt(undefined)} />
      <PaymentSheet
        open={paying !== null}
        onClose={() => setPaying(null)}
        title={t('fin_pay_installment')}
        description={paying?.name}
        amount={paying ? Math.min(Number(paying.monthly_installment) || Number(paying.remaining_amount) || 0, Number(paying.remaining_amount) || 0) || null : null}
        submitLabel={t('fin_pay')}
        onConfirm={(p) => (paying ? pay(paying, p.amount, p.date, p.accountId) : Promise.resolve(false))}
      />
    </div>
  );
}
