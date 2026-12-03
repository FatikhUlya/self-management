'use client';

// An account and its opening balance: the balance on a date. Transactions
// dated before that date are already inside it and are not counted again.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Switch } from '@/components/ui/Checkbox';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { accountsStore, transactionsStore, accountIdOf, type Account } from '@/lib/data/tables/money';

interface AccountSheetProps {
  open: boolean;
  onClose: () => void;
  account?: Account | null;
}

export function AccountSheet({ open, onClose, account }: AccountSheetProps) {
  const { t, locale } = useI18n();
  const actions = useTableActions(accountsStore);
  const accounts = useTable(accountsStore);
  const txs = useTable(transactionsStore);
  const [name, setName] = useState('');
  const [hasOpening, setHasOpening] = useState(false);
  const [opening, setOpening] = useState<number | null>(null);
  const [openingDate, setOpeningDate] = useState(todayISO());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(account?.name ?? '');
    setHasOpening(Boolean(account?.opening_date));
    setOpening(account?.opening_date ? Number(account.opening_balance) || 0 : null);
    setOpeningDate(account?.opening_date ?? todayISO());
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, account?.id]);

  const mine = account ? txs.items.filter((x) => accountIdOf(x, accounts.items) === account.id || x.to_account_id === account.id) : [];
  const before = hasOpening ? mine.filter((x) => x.date < openingDate).length : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError(t('ui_required'));
    if (accounts.items.some((a) => a.id !== account?.id && a.name.trim().toLowerCase() === n.toLowerCase())) return setError(t('fin_account_exists'));
    setSaving(true);
    const openingChanged = hasOpening !== Boolean(account?.opening_date)
      || (hasOpening && (openingDate !== account?.opening_date || (opening ?? 0) !== Number(account?.opening_balance ?? 0)));
    const values = {
      name: n,
      opening_balance: hasOpening ? opening ?? 0 : 0,
      opening_date: hasOpening ? openingDate : null,
      ...(openingChanged ? { opening_recorded_at: hasOpening ? new Date().toISOString() : null } : {}),
    };
    const ok = account ? await actions.update(account.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (ok) onClose();
  };

  const archive = async () => {
    if (!account) return;
    const ok = await actions.update(account.id, { archived_at: account.archived_at ? null : new Date().toISOString() });
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={account ? t('fin_edit_account') : t('fin_add_account')}
      onSubmit={submit}
      footer={
        <>
          {account && mine.length === 0 && (
            <Button
              type="button"
              variant="ghost"
              icon="trash"
              className="mr-auto text-danger"
              onClick={() => {
                actions.remove(account.id, t('fin_account_deleted', { name: account.name }));
                onClose();
              }}
            >
              {t('ui_delete')}
            </Button>
          )}
          {account && mine.length > 0 && (
            <Button type="button" variant="ghost" icon="package" className="mr-auto" onClick={() => void archive()}>
              {account.archived_at ? t('fin_unarchive') : t('fin_archive')}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('fin_account_name')} required error={error}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('fin_account_placeholder')} autoFocus={!account} />
        </Field>
        <Switch checked={hasOpening} onCheckedChange={setHasOpening} label={t('fin_opening')} description={t('fin_opening_hint')} />
        {hasOpening && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fin_opening_amount')}>
              <MoneyInput value={opening} onValueChange={setOpening} />
            </Field>
            <Field label={t('fin_opening_date')}>
              <DatePicker value={openingDate} onValueChange={setOpeningDate} />
            </Field>
          </div>
        )}
        {before > 0 && (
          <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-fg">
            {t('fin_opening_before', { count: before, date: formatDate(openingDate, locale, 'medium') })}
          </p>
        )}
        {account?.opening_recorded_at && (
          <p className="text-caption text-fg-muted">{t('fin_opening_recorded', { date: formatDate(account.opening_recorded_at.slice(0, 10), locale, 'medium') })}</p>
        )}
        {account && mine.length > 0 && <p className="text-caption text-fg-muted">{t('fin_account_has_tx', { count: mine.length })}</p>}
      </div>
    </Sheet>
  );
}
