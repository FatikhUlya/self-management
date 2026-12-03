'use client';

// A decision: what was decided and why, which principle it follows, and
// later what actually happened.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { principlesStore, comparePrinciples, principleText } from '@/lib/data/tables/principles';
import type { Json } from '@/lib/supabase/types';
import { decisionsStore, obj, text, type LifeRecord } from '@/lib/data/tables/self';

type Status = 'open' | 'reviewed';

export function DecisionSheet({ open, onClose, record, review }: { open: boolean; onClose: () => void; record?: LifeRecord | null; review?: boolean }) {
  const t = useT();
  const toast = useToast();
  const principles = useTable(principlesStore).items;
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState<Status>('open');
  const [f, setF] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const d = record ? obj(record.data) : {};
    setTitle(record?.title ?? '');
    setDate(record?.date ?? todayISO());
    setStatus(review || d.status === 'reviewed' ? 'reviewed' : 'open');
    setF(Object.fromEntries(['context', 'options', 'reason', 'principle', 'expected', 'reviewDate', 'outcome'].map((k) => [k, text(d[k])])));
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id, review]);

  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    try {
      const trimmed = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]));
      const data = { ...(record ? obj(record.data) : {}), ...trimmed, status } as Json;
      const values = { title: title.trim(), date: date || null, data };
      if (record) await decisionsStore.update(record.id, values);
      else await decisionsStore.add({ kind: 'decision', ...values });
      toast.success(t('sf_decision_saved'));
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const options = [...principles]
    .sort(comparePrinciples)
    .map((p) => ({ value: p.id, label: principleText(p) }));
  if (f.principle && !options.some((o) => o.value === f.principle)) options.push({ value: f.principle, label: t('sf_principle_missing') });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={record ? (review ? t('sf_review_decision') : t('sf_edit_decision')) : t('sf_add_decision')}
      onSubmit={submit}
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('sf_decision')} required error={error}>
          <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} placeholder={t('sf_decision_placeholder')} autoFocus={!record} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('sf_decided_on')}>
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
          <Field label={t('sf_review_on')}>
            <DatePicker value={f.reviewDate ?? ''} onValueChange={set('reviewDate')} showToday={false} />
          </Field>
        </div>
        <SegmentedControl label={t('cr_status')} value={status} onChange={setStatus} options={[{ value: 'open', label: t('sf_dec_open') }, { value: 'reviewed', label: t('sf_dec_reviewed') }]} />
        {review && (
          <Field label={t('sf_outcome')}>
            <Textarea value={f.outcome ?? ''} onChange={(e) => set('outcome')(e.target.value)} rows={3} autoFocus />
          </Field>
        )}
        <Field label={t('sf_context')}>
          <Textarea value={f.context ?? ''} onChange={(e) => set('context')(e.target.value)} rows={3} placeholder={t('sf_context_placeholder')} />
        </Field>
        <Field label={t('sf_options')}>
          <Textarea value={f.options ?? ''} onChange={(e) => set('options')(e.target.value)} rows={2} />
        </Field>
        <Field label={t('sf_reason')}>
          <Textarea value={f.reason ?? ''} onChange={(e) => set('reason')(e.target.value)} rows={2} />
        </Field>
        <Field label={t('sf_principle_used')}>
          <Select value={f.principle ?? ''} onChange={(e) => set('principle')(e.target.value)} options={[{ value: '', label: t('ui_none') }, ...options]} />
        </Field>
        <Field label={t('sf_expected')}>
          <Textarea value={f.expected ?? ''} onChange={(e) => set('expected')(e.target.value)} rows={2} />
        </Field>
        {!review && (
          <Field label={t('sf_outcome')} hint={t('sf_outcome_hint')}>
            <Textarea value={f.outcome ?? ''} onChange={(e) => set('outcome')(e.target.value)} rows={2} />
          </Field>
        )}
      </div>
    </Sheet>
  );
}
