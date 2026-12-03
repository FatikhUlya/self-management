'use client';

// Body weight for one day. A second weight on the same date replaces the first.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { NumberInput } from '@/components/ui/NumberInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { saveWeight, weightLogsStore, type WeightLog } from '@/lib/data/tables/health';

export function WeightSheet({ open, onClose, log }: { open: boolean; onClose: () => void; log?: WeightLog | null }) {
  const t = useT();
  const toast = useToast();
  const [weight, setWeight] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setWeight(log ? Number(log.weight) : null);
    setDate(log?.date ?? todayISO());
    setNotes(log?.notes ?? '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, log?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weight || weight <= 0) {
      setError(t('hl_weight_required'));
      return;
    }
    setSaving(true);
    try {
      const other = weightLogsStore.getSnapshot().items.find((w) => w.date === date && w.id !== log?.id);
      if (log && !other) await weightLogsStore.update(log.id, { weight, date, notes: notes.trim() || null });
      else {
        // Moving to a date that already has a weight: that day keeps one entry.
        await saveWeight(date, weight, notes.trim() || null);
        if (log) await weightLogsStore.remove(log.id);
      }
      toast.success(t('hl_weight_saved'));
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
      title={log ? t('hl_edit_weight') : t('hl_add_weight')}
      description={t('hl_weight_one_per_day')}
      onSubmit={submit}
      size="sm"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('hl_weight')} required error={error}>
          <NumberInput value={weight} onValueChange={(v) => { setWeight(v); setError(''); }} min={0} max={500} decimal unit="kg" autoFocus />
        </Field>
        <Field label={t('ui_date')}>
          <DatePicker value={date} onValueChange={setDate} />
        </Field>
        <Field label={t('ui_notes')}>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
