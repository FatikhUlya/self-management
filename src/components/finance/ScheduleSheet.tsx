'use client';

// One recurring schedule: what, how much, from which account, how often and
// when next. An installment is turned away: those are followed under Utang.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { isValidISODate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  accountIdOf, categoriesFor, categoryLabel, debtsStore, RECURRING_INTERVALS, RECURRING_LABEL, TX_TYPE_LABEL, type RecurringInterval,
} from '@/lib/data/tables/money';
import { candidateNext, debtOf, isInterval, nextDate, recurringEntriesStore, schedulesStore, type Candidate, type Schedule } from '@/lib/data/tables/recurring';
import { CategoryPicker } from './CategoryPicker';
import { useAccounts } from './useAccounts';

const TYPES = ['expense', 'income'] as const;
type ScheduleType = (typeof TYPES)[number];

interface ScheduleSheetProps {
  open: boolean;
  onClose: () => void;
  schedule?: Schedule | null;
  /** Old marked transactions this one starts from. */
  from?: Candidate | null;
}

export function ScheduleSheet({ open, onClose, schedule, from }: ScheduleSheetProps) {
  const t = useT();
  const toast = useToast();
  const actions = useTableActions(schedulesStore);
  const accounts = useAccounts();
  const debts = useTable(debtsStore).items;
  const entries = useTable(recurringEntriesStore).items;
  const today = todayISO();

  const [type, setType] = useState<ScheduleType>('expense');
  const [amount, setAmount] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [accountId, setAccountId] = useState('');
  const [every, setEvery] = useState<RecurringInterval>('monthly');
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  /** The repeats as opened: unchanged, they keep counting from the same anchor (the 31st stays the 31st). */
  const [opened, setOpened] = useState<{ every: RecurringInterval; date: string; anchor: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const src = schedule ?? from?.latest ?? null;
    const ty: ScheduleType = src?.type === 'income' ? 'income' : 'expense';
    const start = schedule && isInterval(schedule.repeat_every)
      ? { every: schedule.repeat_every, date: nextDate(schedule, entries, today), anchor: schedule.anchor_date }
      : from ? { every: from.every, date: candidateNext(from, today), anchor: from.latest.date } : null;
    setType(ty);
    setAmount(src ? Number(src.amount) : null);
    setTitle(src?.title ?? '');
    setCategory(src?.category ?? categoriesFor(ty)[0]);
    setAccountId((schedule ? schedule.account_id : from ? accountIdOf(from.latest, accounts.all) : accounts.active[0]?.id) ?? '');
    setNotes(src?.notes ?? '');
    setEvery(start?.every ?? 'monthly');
    setDate(start?.date ?? today);
    setOpened(start);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, schedule?.id, from?.key]);

  const changeType = (next: ScheduleType) => {
    setType(next);
    setCategory((c) => (categoriesFor(next).includes(c) ? c : categoriesFor(next)[0]));
  };
  const cats = categoriesFor(type);
  if (category && !cats.includes(category)) cats.push(category);
  const sameRepeats = Boolean(opened && opened.every === every && opened.date === date);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    const name = title.trim() || categoryLabel(category, t);
    const anchor_date = sameRepeats ? opened!.anchor : date;
    if (!amount || amount <= 0) err.amount = t('fin_amount_required');
    if (!accountId) err.account = t('fin_need_account');
    if (!isValidISODate(date)) err.date = t('ui_required');
    else if (!sameRepeats && date < today) err.date = t('rec_date_past');
    const debt = !err.amount && !err.date ? debtOf({ type, title: name, amount: amount!, category, repeat_every: every, anchor_date }, debts) : null;
    if (debt) err.title = t('rec_is_debt', { name: debt.name });
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    const values = {
      type, title: name, amount: amount!, category, account_id: accountId, notes: notes.trim() || null, repeat_every: every, anchor_date,
      // Unchanged repeats keep the dates that are still waiting for an answer.
      from_date: schedule && sameRepeats ? schedule.from_date : date,
    };
    const ok = schedule ? await actions.update(schedule.id, values) : Boolean(await actions.add({ ...values, status: 'active' }));
    setSaving(false);
    if (!ok) return;
    toast.success(t(schedule ? 'rec_saved' : 'rec_added'));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t(schedule ? 'rec_edit' : 'rec_add')}
      description={t('rec_sheet_desc')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <SegmentedControl fullWidth label={t('fin_type')} value={type} onChange={changeType} options={TYPES.map((v) => ({ value: v, label: t(TX_TYPE_LABEL[v]) }))} />
        <Field label={t('fin_title')} hint={t('ui_optional')} error={errors.title}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={categoryLabel(category, t)} />
        </Field>
        <Field label={t('fin_amount')} required error={errors.amount}>
          <MoneyInput value={amount} onValueChange={setAmount} />
        </Field>
        <SegmentedControl fullWidth label={t('rec_every')} value={every} onChange={setEvery} options={RECURRING_INTERVALS.map((v) => ({ value: v, label: t(RECURRING_LABEL[v]) }))} />
        <Field label={t('rec_next_date')} required hint={schedule && !sameRepeats ? t('rec_restart_hint') : t('rec_next_hint')} error={errors.date}>
          <DatePicker value={date} onValueChange={setDate} />
        </Field>
        <Field label={t('fin_account')} required error={errors.account}>
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accounts.options(accountId, accountId ? undefined : t('fin_pick_account'))} />
        </Field>
        <CategoryPicker label={t('fin_category')} value={category} onChange={setCategory} options={cats.map((c) => ({ value: c, label: categoryLabel(c, t) }))} />
        <Field label={t('ui_notes')} hint={t('ui_optional')}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
      </div>
    </Sheet>
  );
}
