'use client';

// A workout recorded as a duration only: running, swimming, any cardio.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { NumberInput } from '@/components/ui/NumberInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useTableActions } from '@/lib/data/useTableActions';
import { workoutsStore, CARDIO_TYPES, CARDIO_LABEL, isCardioType, type CardioType, type Workout } from '@/lib/data/tables/health';

export function CardioSheet({ open, onClose, workout }: { open: boolean; onClose: () => void; workout?: Workout | null }) {
  const t = useT();
  const toast = useToast();
  const actions = useTableActions(workoutsStore);
  const [lastType, setLastType] = usePersistentState<CardioType>('health:cardio', 'Lari', CARDIO_TYPES);
  const [activity, setActivity] = useState<string>('Lari');
  const [minutes, setMinutes] = useState<number | null>(30);
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setActivity(workout ? workout.activity || workout.program || workout.type || 'Other' : lastType);
    setMinutes(workout ? workout.minutes ?? null : 30);
    setDate(workout?.date ?? todayISO());
    setNotes(workout?.notes ?? '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, workout?.id]);

  const options = CARDIO_TYPES.map((c) => ({ value: c as string, label: t(CARDIO_LABEL[c]) }));
  if (!isCardioType(activity)) options.push({ value: activity, label: activity });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!minutes || minutes <= 0) {
      setError(t('hl_minutes_required'));
      return;
    }
    setSaving(true);
    const values = { date, type: activity, program: activity, activity, category: 'simple', minutes, notes: notes.trim() || null };
    const ok = workout ? await actions.update(workout.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (!ok) return;
    if (isCardioType(activity)) setLastType(activity);
    if (!workout) toast.success(t('hl_workout_saved'));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={workout ? t('hl_edit_cardio') : t('hl_add_cardio')}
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
        <SegmentedControl label={t('hl_activity_type')} value={activity} onChange={setActivity} options={options} />
        <Field label={t('hl_minutes')} required error={error}>
          <NumberInput value={minutes} onValueChange={(v) => { setMinutes(v); setError(''); }} min={1} max={1440} unit={t('hl_min')} />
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
