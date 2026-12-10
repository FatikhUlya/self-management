'use client';

// Check one automatic event: fix what the parser missed and record it, or
// ignore it. A possible transfer is confirmed in one tap (both sides at once).
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Checkbox } from '@/components/ui/Checkbox';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/lib/i18n/context';
import { formatMoney } from '@/lib/format';
import { formatTimestamp } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { transactionsStore, categoriesFor, categoryLabel, TX_TYPES, TX_TYPE_LABEL, type TxType } from '@/lib/data/tables/money';
import { directionOf, ignoreEvent, learnPattern, reasonLabel, recordEvent, type FinanceEvent } from '@/lib/data/tables/automation';
import { providerLabel } from '@/lib/finance-automation/parse';
import { useAccounts } from '../useAccounts';
import { CategoryPicker } from '../CategoryPicker';

interface ReviewSheetProps {
  event: FinanceEvent | null;
  pair: FinanceEvent | null;
  onClose: () => void;
}

export function ReviewSheet({ event, pair, onClose }: ReviewSheetProps) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const accounts = useAccounts();
  const txs = useTable(transactionsStore);
  const [type, setType] = useState<TxType>('expense');
  const [amount, setAmount] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState('');
  const [learn, setLearn] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!event) return;
    const dir = directionOf(event.kind);
    const ty: TxType = pair ? 'transfer' : dir > 0 ? 'income' : 'expense';
    const out = pair && directionOf(pair.kind) < 0 ? pair : event;
    const into = pair && out === pair ? event : pair;
    setType(ty);
    setAmount(event.amount === null ? null : Math.round(Number(event.amount)));
    setTitle(event.merchant || event.description?.slice(0, 80) || '');
    setCategory(event.suggested_category && categoriesFor(ty).includes(event.suggested_category) ? event.suggested_category : categoriesFor(ty)[0] ?? '');
    setAccountId((ty === 'transfer' ? out.account_id : event.account_id) ?? '');
    setToAccountId(into?.account_id ?? '');
    setDate(event.local_date);
    setLearn(true);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id, pair?.id]);

  if (!event) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;

  const changeType = (next: TxType) => {
    setType(next);
    if (next !== 'transfer') setCategory((c) => (categoriesFor(next).includes(c) ? c : categoriesFor(next)[0]));
  };
  const used = Array.from(new Set(txs.items.filter((x) => x.type === type).map((x) => x.category)));
  const catOptions = categoriesFor(type, used).map((c) => ({ value: c, label: categoryLabel(c, t) }));
  const pattern = learnPattern(event);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!amount || amount <= 0) err.amount = t('fin_amount_required');
    if (!accountId) err.account = t('ui_required');
    if (type === 'transfer' && !toAccountId) err.to = t('ui_required');
    if (type === 'transfer' && toAccountId && toAccountId === accountId) err.to = t('fin_same_account');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    try {
      const toName = accounts.all.find((a) => a.id === toAccountId)?.name ?? '';
      const fallback = type === 'transfer' ? t('fin_transfer_title', { to: toName }) : categoryLabel(category, t);
      const finalTitle = title.trim() || fallback;
      await recordEvent(
        event,
        { type, amount: amount!, title: finalTitle, category, date, accountId, toAccountId: type === 'transfer' ? toAccountId : null, learn },
        type === 'transfer' ? pair : null,
        t('fin_fee_title', { title: finalTitle }),
      );
      toast.success(t('auto_recorded'));
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const ignore = async () => {
    setSaving(true);
    try {
      await ignoreEvent(event);
      toast.success(t('auto_ignored'));
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('auto_review_title')}
      description={`${providerLabel(event.provider)} · ${formatTimestamp(event.occurred_at, locale)}`}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" className="mr-auto" disabled={saving} onClick={() => void ignore()}>{t('auto_ignore')}</Button>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('auto_record')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1 rounded-md bg-surface-2 px-3 py-2 text-sm">
          <p className="font-medium text-fg">{reasonLabel(event, t)}</p>
          {pair && (
            <p className="text-fg-muted">
              {t('auto_pair_note', { provider: providerLabel(pair.provider), amount: formatMoney(Number(pair.amount) || 0, locale) })}
            </p>
          )}
          {event.excerpt && <p className="whitespace-pre-line break-words text-fg-muted">{event.excerpt}</p>}
        </div>

        <SegmentedControl fullWidth label={t('fin_type')} value={type} onChange={changeType} options={TX_TYPES.map((v) => ({ value: v, label: t(TX_TYPE_LABEL[v]) }))} />
        <Field label={t('fin_amount')} required error={errors.amount}>
          <MoneyInput value={amount} onValueChange={setAmount} />
        </Field>
        {type !== 'transfer' && <CategoryPicker label={t('fin_category')} value={category} onChange={setCategory} options={catOptions} />}
        <div className={type === 'transfer' ? 'grid gap-4 sm:grid-cols-2' : ''}>
          <Field label={type === 'transfer' ? t('fin_from_account') : t('fin_account')} required error={errors.account}>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accounts.options(accountId, t('fin_pick_account'))} />
          </Field>
          {type === 'transfer' && (
            <Field label={t('fin_to_account')} required error={errors.to}>
              <Select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} options={accounts.options(toAccountId, t('fin_pick_account'))} />
            </Field>
          )}
        </div>
        <Field label={t('fin_title')} hint={t('ui_optional')}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('ui_date')}>
          <DatePicker value={date} onValueChange={setDate} />
        </Field>
        {pattern && (
          <Checkbox checked={learn} onCheckedChange={setLearn} label={t('auto_learn', { name: pattern })} description={t('auto_learn_hint')} />
        )}
      </div>
    </Sheet>
  );
}
