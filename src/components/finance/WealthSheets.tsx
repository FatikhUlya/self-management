'use client';

// Assets (what you own) and debts (what you still owe).
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { useT } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import { assetsStore, debtsStore, ASSET_CATEGORIES, ASSET_CATEGORY_KEY, type Asset, type Debt } from '@/lib/data/tables/money';

interface SheetProps<T> {
  open: boolean;
  onClose: () => void;
  item?: T | null;
}

function Footer({ onDelete, onClose, saving }: { onDelete?: () => void; onClose: () => void; saving: boolean }) {
  const t = useT();
  return (
    <>
      {onDelete && (
        <Button type="button" variant="ghost" icon="trash" className="mr-auto text-danger" onClick={onDelete}>{t('ui_delete')}</Button>
      )}
      <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
      <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
    </>
  );
}

export function AssetSheet({ open, onClose, item }: SheetProps<Asset>) {
  const t = useT();
  const actions = useTableActions(assetsStore);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(ASSET_CATEGORIES[0]);
  const [value, setValue] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(item?.name ?? '');
    setCategory(item?.category ?? ASSET_CATEGORIES[0]);
    setValue(item ? Number(item.value) : null);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  const cats: string[] = [...ASSET_CATEGORIES];
  if (category && !cats.includes(category)) cats.push(category);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!name.trim()) err.name = t('ui_required');
    if (value == null || value < 0) err.value = t('fin_amount_required');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    const values = { name: name.trim(), category, value: value! };
    const ok = item ? await actions.update(item.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? t('fin_edit_asset') : t('fin_add_asset')}
      onSubmit={submit}
      footer={<Footer saving={saving} onClose={onClose} onDelete={item ? () => { actions.remove(item.id, t('fin_item_deleted', { name: item.name })); onClose(); } : undefined} />}
    >
      <div className="space-y-4">
        <Field label={t('fin_asset_name')} required error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('fin_asset_placeholder')} />
        </Field>
        <Field label={t('fin_category')}>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} options={cats.map((c) => ({ value: c, label: ASSET_CATEGORY_KEY[c] ? t(ASSET_CATEGORY_KEY[c]) : c }))} />
        </Field>
        <Field label={t('fin_asset_value')} required error={errors.value}>
          <MoneyInput value={value} onValueChange={setValue} />
        </Field>
      </div>
    </Sheet>
  );
}

export function DebtSheet({ open, onClose, item, initial, onSaved }: SheetProps<Debt> & {
  /** Prefilled for a new debt, e.g. from an Inbox note. */
  initial?: { name?: string; total?: number | null };
  onSaved?: (debt: Debt) => void;
}) {
  const t = useT();
  const actions = useTableActions(debtsStore);
  const [name, setName] = useState('');
  const [total, setTotal] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [installment, setInstallment] = useState<number | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [nextDue, setNextDue] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(item?.name ?? initial?.name ?? '');
    setTotal(item ? Number(item.total_amount) : initial?.total ?? null);
    setRemaining(item ? Number(item.remaining_amount) : null);
    setInstallment(item ? Number(item.monthly_installment) || null : null);
    setDueDate(item?.due_date ?? '');
    setNextDue(item?.next_due_date ?? '');
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!name.trim()) err.name = t('ui_required');
    if (!total || total <= 0) err.total = t('fin_amount_required');
    if (remaining != null && total && remaining > total) err.remaining = t('fin_remaining_too_big');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    const values = {
      name: name.trim(),
      total_amount: total!,
      remaining_amount: remaining ?? total!,
      monthly_installment: installment ?? 0,
      due_date: dueDate || null,
      next_due_date: nextDue || null,
    };
    const added = item ? null : await actions.add(values);
    const ok = item ? await actions.update(item.id, values) : Boolean(added);
    setSaving(false);
    if (!ok) return;
    if (added) onSaved?.(added);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? t('fin_edit_debt') : t('fin_add_debt')}
      onSubmit={submit}
      footer={<Footer saving={saving} onClose={onClose} onDelete={item ? () => { actions.remove(item.id, t('fin_item_deleted', { name: item.name })); onClose(); } : undefined} />}
    >
      <div className="space-y-4">
        <Field label={t('fin_debt_name')} required error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('fin_debt_placeholder')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('fin_debt_total')} required error={errors.total}>
            <MoneyInput value={total} onValueChange={setTotal} />
          </Field>
          <Field label={t('fin_debt_remaining')} hint={t('fin_debt_remaining_hint')} error={errors.remaining}>
            <MoneyInput value={remaining} onValueChange={setRemaining} />
          </Field>
          <Field label={t('fin_debt_installment')} hint={t('ui_optional')}>
            <MoneyInput value={installment} onValueChange={setInstallment} />
          </Field>
          <Field label={t('fin_debt_next_due')} hint={t('ui_optional')}>
            <DatePicker value={nextDue} onValueChange={setNextDue} />
          </Field>
          <Field label={t('fin_debt_due')} hint={t('fin_debt_due_hint')}>
            <DatePicker value={dueDate} onValueChange={setDueDate} />
          </Field>
        </div>
      </div>
    </Sheet>
  );
}
