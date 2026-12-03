'use client';

// One body measurement: weight, body fat, sizes and a progress photo.
// The weight is also written to the weight log of that day.
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Textarea } from '@/components/ui/Input';
import { NumberInput } from '@/components/ui/NumberInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { compressPhoto } from '@/lib/photo';
import type { Json } from '@/lib/supabase/types';
import {
  bodyStore, bodyData, saveWeight, sizeOf, BODY_SIZES, BODY_SIZE_LABEL, type BodySize, type LifeRecord,
} from '@/lib/data/tables/health';

type Numbers = Record<'weight' | 'bodyFat' | BodySize, number | null>;
const EMPTY: Numbers = { weight: null, bodyFat: null, waist: null, chest: null, hip: null, arm: null, thigh: null };

export function BodySheet({ open, onClose, record }: { open: boolean; onClose: () => void; record?: LifeRecord | null }) {
  const t = useT();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<Numbers>(EMPTY);
  const [date, setDate] = useState(todayISO());
  const [photo, setPhoto] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const d = record ? bodyData(record) : {};
    setValues({
      weight: sizeOf(d.weight), bodyFat: sizeOf(d.bodyFat),
      waist: sizeOf(d.waist), chest: sizeOf(d.chest), hip: sizeOf(d.hip), arm: sizeOf(d.arm), thigh: sizeOf(d.thigh),
    });
    setDate(record?.date ?? todayISO());
    setPhoto(typeof d.photo === 'string' ? d.photo : '');
    setNotes(typeof d.notes === 'string' ? d.notes : '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id]);

  const set = (k: keyof Numbers) => (v: number | null) => {
    setValues((s) => ({ ...s, [k]: v }));
    setError('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Object.values(values).some((v) => v) && !photo) {
      setError(t('hl_body_need_one'));
      return;
    }
    setSaving(true);
    try {
      // Fields this form does not show are kept as they were.
      const data = { ...(record ? bodyData(record) : {}), ...values, photo, notes: notes.trim() } as unknown as Json;
      if (record) await bodyStore.update(record.id, { date, data });
      else await bodyStore.add({ kind: 'body', date, title: null, data });
      if (values.weight) await saveWeight(date, values.weight, record ? undefined : t('hl_from_body'));
      toast.success(t('hl_body_saved'));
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
      title={record ? t('hl_edit_body') : t('hl_add_body')}
      description={t('hl_body_hint')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={busy}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('ui_date')} className="col-span-2">
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
          <Field label={t('hl_weight')}>
            <NumberInput value={values.weight} onValueChange={set('weight')} min={0} max={500} decimal unit="kg" />
          </Field>
          <Field label={t('hl_body_fat')}>
            <NumberInput value={values.bodyFat} onValueChange={set('bodyFat')} min={0} max={100} decimal unit="%" />
          </Field>
          {BODY_SIZES.map((k) => (
            <Field key={k} label={t(BODY_SIZE_LABEL[k])}>
              <NumberInput value={values[k]} onValueChange={set(k)} min={0} max={400} decimal unit="cm" />
            </Field>
          ))}
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-medium text-fg">{t('hl_photo')}</span>
          <div className="flex flex-wrap items-center gap-3">
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={t('hl_photo')} className="h-20 w-20 rounded-lg border border-border object-cover" />
            )}
            <Button type="button" variant="secondary" icon="camera" loading={busy} onClick={() => file.current?.click()}>
              {photo ? t('hl_photo_replace') : t('hl_photo_pick')}
            </Button>
            <input
              ref={file}
              type="file"
              accept="image/*"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={async (e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                if (!picked) return;
                setBusy(true);
                try { setPhoto(await compressPhoto(picked)); setError(''); } catch { toast.error(t('hl_photo_failed')); } finally { setBusy(false); }
              }}
            />
            {photo && <Button type="button" variant="ghost" icon="trash" onClick={() => setPhoto('')}>{t('hl_photo_remove')}</Button>}
          </div>
        </div>

        <Field label={t('ui_notes')}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
      </div>
    </Sheet>
  );
}
