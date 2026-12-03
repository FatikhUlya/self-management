'use client';

// Something to buy, weighed first: price, urgency, benefit, an alternative.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useT } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  wishlistStore, urgencyOf, wishStatusOf, URGENCIES, URGENCY_LABEL, WISH_STATUSES, WISH_STATUS_LABEL,
  type WishItem, type Urgency, type WishStatus,
} from '@/lib/data/tables/money';

interface WishSheetProps {
  open: boolean;
  onClose: () => void;
  item?: WishItem | null;
}

export function WishSheet({ open, onClose, item }: WishSheetProps) {
  const t = useT();
  const actions = useTableActions(wishlistStore);
  const [name, setName] = useState('');
  const [price, setPrice] = useState<number | null>(null);
  const [urgency, setUrgency] = useState<Urgency>('medium');
  const [status, setStatus] = useState<WishStatus>('planned');
  const [store, setStore] = useState('');
  const [benefit, setBenefit] = useState('');
  const [alternative, setAlternative] = useState('');
  const [date, setDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(item?.name ?? '');
    setPrice(item?.price != null ? Number(item.price) : null);
    setUrgency(item ? urgencyOf(item) : 'medium');
    setStatus(item ? wishStatusOf(item) : 'planned');
    setStore(item?.store ?? '');
    setBenefit(item?.benefit ?? '');
    setAlternative(item?.alternative ?? '');
    setDate(item?.target_date ?? '');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError(t('ui_required'));
    setSaving(true);
    const values = {
      name: name.trim(),
      price,
      urgency,
      status,
      store: store.trim() || null,
      benefit: benefit.trim() || null,
      alternative: alternative.trim() || null,
      target_date: date || null,
    };
    const ok = item ? await actions.update(item.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? t('wish_edit') : t('wish_add')}
      onSubmit={submit}
      footer={
        <>
          {item && (
            <Button type="button" variant="ghost" icon="trash" className="mr-auto text-danger" onClick={() => { actions.remove(item.id, t('fin_item_deleted', { name: item.name })); onClose(); }}>
              {t('ui_delete')}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('wish_name')} required error={error}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('wish_name_placeholder')} autoFocus={!item} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('wish_price')} hint={t('ui_optional')}>
            <MoneyInput value={price} onValueChange={setPrice} />
          </Field>
          <Field label={t('wish_date')} hint={t('ui_optional')}>
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
        </div>
        <SegmentedControl fullWidth label={t('wish_urgency')} value={urgency} onChange={setUrgency} options={URGENCIES.map((u) => ({ value: u, label: t(URGENCY_LABEL[u]) }))} />
        {item && (
          <SegmentedControl fullWidth label={t('wish_status')} value={status} onChange={setStatus} options={WISH_STATUSES.map((s) => ({ value: s, label: t(WISH_STATUS_LABEL[s]) }))} />
        )}
        <Field label={t('wish_benefit')} hint={t('wish_benefit_hint')}>
          <Textarea value={benefit} onChange={(e) => setBenefit(e.target.value)} rows={2} />
        </Field>
        <Field label={t('wish_alternative')} hint={t('wish_alternative_hint')}>
          <Textarea value={alternative} onChange={(e) => setAlternative(e.target.value)} rows={2} />
        </Field>
        <Field label={t('wish_store')} hint={t('ui_optional')}>
          <Input value={store} onChange={(e) => setStore(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
