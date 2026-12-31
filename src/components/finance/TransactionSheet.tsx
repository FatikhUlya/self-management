'use client';

// The one transaction form: spending, income or a transfer between accounts.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Checkbox';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  transactionsStore, accountsStore, addTransaction, txValues, categoriesFor, categoryLabel, beforeOpening,
  TX_TYPES, TX_TYPE_LABEL, RECURRING_INTERVALS, RECURRING_LABEL, DEFAULT_ACCOUNT_NAME,
  type Transaction, type TxType, type RecurringInterval,
} from '@/lib/data/tables/money';
import { useAccounts } from './useAccounts';
import { CategoryPicker } from './CategoryPicker';

interface TransactionSheetProps {
  open: boolean;
  onClose: () => void;
  transaction?: Transaction | null;
  /** Prefilled for a new one, e.g. from an Inbox note. */
  initial?: { title?: string; notes?: string; amount?: number | null; type?: 'expense' | 'income'; category?: string | null; date?: string | null; accountId?: string | null; recurring?: RecurringInterval | null };
  /** After a new one is saved: the transaction, and the ids of every row made (a transfer fee is a second row). */
  onSaved?: (transaction: Transaction, made: string[]) => void;
}

const isType = (v: string): v is TxType => (TX_TYPES as readonly string[]).includes(v);
const isInterval = (v: string | null): v is RecurringInterval => (RECURRING_INTERVALS as readonly string[]).includes(v ?? '');

export function TransactionSheet({ open, onClose, transaction, initial, onSaved }: TransactionSheetProps) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const actions = useTableActions(transactionsStore);
  const txs = useTable(transactionsStore);
  const accounts = useAccounts();
  const [lastAccount, setLastAccount] = usePersistentState<string>('finance:account', '');
  const [lastType, setLastType] = usePersistentState<'expense' | 'income'>('finance:type', 'expense', ['expense', 'income']);

  const [type, setType] = useState<TxType>('expense');
  const [amount, setAmount] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [newAccount, setNewAccount] = useState(DEFAULT_ACCOUNT_NAME);
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [recurring, setRecurring] = useState<RecurringInterval | null>(null);
  const [fee, setFee] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const tx = transaction;
    const ty = tx && isType(tx.type) ? tx.type : initial?.type ?? lastType;
    const fallback = accounts.all.find((a) => a.id === initial?.accountId)?.id ?? accounts.active.find((a) => a.id === lastAccount)?.id ?? accounts.active[0]?.id ?? '';
    setType(ty);
    setAmount(tx ? Number(tx.amount) : initial?.amount ?? null);
    setTitle(tx?.title ?? initial?.title ?? '');
    setCategory(tx?.category ?? initial?.category ?? categoriesFor(ty)[0] ?? '');
    setAccountId(tx ? tx.account_id ?? accounts.all.find((a) => a.name.trim().toLowerCase() === (tx.account || DEFAULT_ACCOUNT_NAME).trim().toLowerCase())?.id ?? '' : fallback);
    setToAccountId(tx?.to_account_id ?? '');
    setNewAccount(DEFAULT_ACCOUNT_NAME);
    setDate(tx?.date ?? initial?.date ?? todayISO());
    setNotes(tx?.notes ?? initial?.notes ?? '');
    setRecurring(tx?.is_recurring && isInterval(tx.recurring_interval) ? tx.recurring_interval : (!tx && initial?.recurring) || null);
    setFee(null);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, transaction?.id]);

  const changeType = (next: TxType) => {
    setType(next);
    if (next !== 'transfer') setCategory((c) => (categoriesFor(next).includes(c) ? c : categoriesFor(next)[0]));
  };

  const noAccounts = accounts.state.status === 'ready' && accounts.all.length === 0;
  const account = accounts.all.find((a) => a.id === accountId);
  const toAccount = accounts.all.find((a) => a.id === toAccountId);
  // Old custom categories of this type only (Gaji is not offered for spending).
  const used = Array.from(new Set(txs.items.filter((x) => x.type === type).map((x) => x.category)));
  const cats = categoriesFor(type, used);
  // An old category (even "Transfer" on an unpaired half) stays as it was.
  if (category && !cats.includes(category)) cats.push(category);
  // Most used for this type first; ties keep the list's own order.
  const uses = new Map<string, number>();
  for (const x of txs.items) if (x.type === type) uses.set(x.category, (uses.get(x.category) ?? 0) + 1);
  const catOptions = cats
    .map((c, i) => ({ c, i, n: uses.get(c) ?? 0 }))
    .sort((x, y) => y.n - x.n || x.i - y.i)
    .map(({ c }) => ({ value: c, label: categoryLabel(c, t) }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!amount || amount <= 0) err.amount = t('fin_amount_required');
    if (!noAccounts && !accountId) err.account = t('ui_required');
    if (noAccounts && !newAccount.trim()) err.account = t('ui_required');
    if (type === 'transfer' && !toAccountId) err.to = t('ui_required');
    if (type === 'transfer' && toAccountId && toAccountId === accountId) err.to = t('fin_same_account');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    try {
      let fromId = accountId;
      if (noAccounts) fromId = (await accountsStore.add({ name: newAccount.trim(), opening_balance: 0 })).id;
      const list = accountsStore.getSnapshot().items;
      const defaultTitle = type === 'transfer'
        ? t('fin_transfer_title', { to: toAccount?.name ?? '' })
        : categoryLabel(category, t);
      const input = {
        type, title: title.trim() || defaultTitle, amount: amount!, date, category, accountId: fromId,
        toAccountId: type === 'transfer' ? toAccountId : null, notes, recurring: type === 'transfer' ? null : recurring, fee: fee ?? 0,
      };
      if (transaction) {
        const ok = await actions.update(transaction.id, txValues(input, list));
        if (!ok) return;
      } else {
        const known = new Set(transactionsStore.getSnapshot().items.map((x) => x.id));
        const saved = await addTransaction(input, list, t('fin_fee_title', { title: input.title }));
        toast.success(t('fin_saved'));
        onSaved?.(saved, transactionsStore.getSnapshot().items.filter((x) => !known.has(x.id)).map((x) => x.id));
      }
      setLastAccount(fromId);
      if (type !== 'transfer') setLastType(type);
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={transaction ? t('fin_edit_tx') : t('fin_add_tx')}
      onSubmit={submit}
      footer={
        <>
          {transaction && (
            <Button
              type="button"
              variant="ghost"
              icon="trash"
              className="mr-auto text-danger"
              onClick={() => {
                actions.remove(transaction.id, t('fin_tx_deleted', { title: transaction.title }));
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
        <SegmentedControl fullWidth label={t('fin_type')} value={type} onChange={changeType} options={TX_TYPES.map((v) => ({ value: v, label: t(TX_TYPE_LABEL[v]) }))} />
        <Field label={t('fin_amount')} required error={errors.amount}>
          <MoneyInput value={amount} onValueChange={setAmount} autoFocus={!transaction} />
        </Field>
        {type !== 'transfer' && (
          <CategoryPicker label={t('fin_category')} value={category} onChange={setCategory} options={catOptions} />
        )}
        {noAccounts ? (
          <Field label={t('fin_new_account')} hint={t('fin_new_account_hint')} required error={errors.account}>
            <Input value={newAccount} onChange={(e) => setNewAccount(e.target.value)} />
          </Field>
        ) : (
          <div className={type === 'transfer' ? 'grid gap-4 sm:grid-cols-2' : ''}>
            <Field label={type === 'transfer' ? t('fin_from_account') : t('fin_account')} required error={errors.account}>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accounts.options(accountId, accountId ? undefined : t('fin_pick_account'))} />
            </Field>
            {type === 'transfer' && (
              <Field label={t('fin_to_account')} required error={errors.to}>
                <Select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} options={accounts.options(toAccountId, t('fin_pick_account'))} />
              </Field>
            )}
          </div>
        )}
        {type === 'transfer' && accounts.active.length < 2 && !noAccounts && (
          <p className="text-sm text-fg-muted">
            {t('fin_transfer_needs_two')} <Link href="/finance/accounts" className="text-primary-text underline" onClick={onClose}>{t('fin_manage_accounts')}</Link>
          </p>
        )}
        <Field label={t('fin_title')} hint={t('ui_optional')}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === 'transfer' ? t('fin_transfer_title', { to: toAccount?.name ?? '…' }) : categoryLabel(category, t)} />
        </Field>
        <Field label={t('ui_date')} hint={beforeOpening(date, account) ? t('fin_before_opening', { date: formatDate(account!.opening_date!, locale, 'medium') }) : undefined}>
          <DatePicker value={date} onValueChange={setDate} />
        </Field>
        {type === 'transfer' && !transaction && (
          <Field label={t('fin_fee')} hint={t('fin_fee_hint')}>
            <MoneyInput value={fee} onValueChange={setFee} />
          </Field>
        )}
        {type !== 'transfer' && (
          <>
            <Switch checked={recurring !== null} onCheckedChange={(on) => setRecurring(on ? 'monthly' : null)} label={t('fin_recurring')} description={t('fin_recurring_hint')} />
            {recurring && (
              <SegmentedControl label={t('fin_recurring')} value={recurring} onChange={setRecurring} options={RECURRING_INTERVALS.map((v) => ({ value: v, label: t(RECURRING_LABEL[v]) }))} />
            )}
          </>
        )}
        <Field label={t('ui_notes')} hint={t('ui_optional')}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
      </div>
    </Sheet>
  );
}
