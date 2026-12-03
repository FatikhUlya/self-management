'use client';

// "How much, when, from which account": paying an installment, buying a
// wishlist item, adding to savings.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useAccounts } from './useAccounts';

export interface Payment {
  amount: number;
  date: string;
  accountId: string | null;
}

interface PaymentSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  amount?: number | null;
  /** Ask for the account (and date) the money comes from. */
  withAccount?: boolean;
  submitLabel: string;
  onConfirm: (p: Payment) => Promise<boolean>;
}

export function PaymentSheet({ open, onClose, title, description, amount: initial, withAccount = true, submitLabel, onConfirm }: PaymentSheetProps) {
  const t = useT();
  const accounts = useAccounts();
  const [lastAccount] = usePersistentState<string>('finance:account', '');
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [accountId, setAccountId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount(initial ?? null);
    setDate(todayISO());
    setAccountId(accounts.active.find((a) => a.id === lastAccount)?.id ?? accounts.active[0]?.id ?? '');
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!amount || amount <= 0) err.amount = t('fin_amount_required');
    if (withAccount && !accountId) err.account = t('fin_need_account');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    const ok = await onConfirm({ amount: amount!, date, accountId: withAccount ? accountId : null });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      onSubmit={submit}
      size="sm"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{submitLabel}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('fin_amount')} required error={errors.amount}>
          <MoneyInput value={amount} onValueChange={setAmount} autoFocus />
        </Field>
        {withAccount && (
          <>
            <Field label={t('fin_account')} required error={errors.account}>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accounts.options(accountId, accountId ? undefined : t('fin_pick_account'))} />
            </Field>
            <Field label={t('ui_date')}>
              <DatePicker value={date} onValueChange={setDate} />
            </Field>
          </>
        )}
      </div>
    </Sheet>
  );
}
