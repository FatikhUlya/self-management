'use client';

// A savings pot: a target amount, what is in it, by when, kept in which
// account, and (optionally) the annual goal it serves.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { savingsStore, lifeGoalsStore, linkableGoals, categoryOf, type Savings } from '@/lib/data/tables/lifeGoals';
import { useAccounts } from './useAccounts';

interface SavingsSheetProps {
  open: boolean;
  onClose: () => void;
  item?: Savings | null;
}

export function SavingsSheet({ open, onClose, item }: SavingsSheetProps) {
  const t = useT();
  const actions = useTableActions(savingsStore);
  const goals = useTable(lifeGoalsStore);
  const accounts = useAccounts();
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState<number | null>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [accountId, setAccountId] = useState('');
  const [goalId, setGoalId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(item?.title ?? '');
    setTarget(item ? Number(item.target_amount) : null);
    setCurrent(item ? Number(item.current_amount) : null);
    setDate(item?.target_date ?? '');
    setAccountId(item?.account_id ?? '');
    setGoalId(item?.life_goal_id ?? '');
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  // Finance goals first; a goal already linked stays in the list.
  const goalOptions = linkableGoals(goals.items)
    .concat(goals.items.filter((g) => g.id === goalId && g.status === 'dropped'))
    .sort((a, b) => Number(categoryOf(b) === 'finance') - Number(categoryOf(a) === 'finance') || a.title.localeCompare(b.title))
    .map((g) => ({ value: g.id, label: g.title }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!title.trim()) err.title = t('ui_required');
    if (!target || target <= 0) err.target = t('fin_amount_required');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    const values = {
      title: title.trim(),
      target_amount: target!,
      current_amount: current ?? 0,
      target_date: date || null,
      account_id: accountId || null,
      // The old name link is kept in step for older app versions.
      linked_account_name: accounts.all.find((a) => a.id === accountId)?.name ?? (accountId ? item?.linked_account_name ?? null : null),
      life_goal_id: goalId || null,
    };
    const ok = item ? await actions.update(item.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? t('sav_edit') : t('sav_add')}
      onSubmit={submit}
      footer={
        <>
          {item && (
            <Button type="button" variant="ghost" icon="trash" className="mr-auto text-danger" onClick={() => { actions.remove(item.id, t('fin_item_deleted', { name: item.title })); onClose(); }}>
              {t('ui_delete')}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('sav_title')} required error={errors.title}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('sav_title_placeholder')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('sav_target')} required error={errors.target}>
            <MoneyInput value={target} onValueChange={setTarget} />
          </Field>
          <Field label={t('sav_current')}>
            <MoneyInput value={current} onValueChange={setCurrent} />
          </Field>
          <Field label={t('sav_date')} hint={t('ui_optional')}>
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
          <Field label={t('sav_account')} hint={t('ui_optional')}>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accounts.options(accountId, t('sav_no_account'))} />
          </Field>
        </div>
        <Field label={t('sav_goal')} hint={t('sav_goal_hint')}>
          <Select value={goalId} onChange={(e) => setGoalId(e.target.value)} options={[{ value: '', label: t('sav_no_goal') }, ...goalOptions]} />
        </Field>
      </div>
    </Sheet>
  );
}
