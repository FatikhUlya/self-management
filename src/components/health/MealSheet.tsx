'use client';

// One meal form. The AI photo button fills the fields from a picture; the
// numbers stay editable and the picture is not kept.
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { NumberInput } from '@/components/ui/NumberInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { compressPhoto } from '@/lib/photo';
import { authJsonHeaders } from '@/lib/supabase/client';
import { useTableActions } from '@/lib/data/useTableActions';
import { mealsStore, mealTypeAt, isMealType, MEAL_TYPES, MEAL_TYPE_LABEL, type Meal } from '@/lib/data/tables/health';

interface MealSheetProps {
  open: boolean;
  onClose: () => void;
  meal?: Meal | null;
  /** Date for a new meal; today when left out. */
  date?: string;
}

interface AiResult {
  foods?: { name?: string; estimated_grams?: number; confidence?: number }[];
  total?: { calories?: number; carbs_g?: number; protein_g?: number; fat_g?: number };
  error?: string;
}

const round = (n: unknown) => (Number.isFinite(Number(n)) ? Math.round(Number(n)) : null);

export function MealSheet({ open, onClose, meal, date: initialDate }: MealSheetProps) {
  const t = useT();
  const toast = useToast();
  const actions = useTableActions(mealsStore);
  const file = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<string>('Snack');
  const [food, setFood] = useState('');
  const [portion, setPortion] = useState('');
  const [calories, setCalories] = useState<number | null>(null);
  const [protein, setProtein] = useState<number | null>(null);
  const [carbs, setCarbs] = useState<number | null>(null);
  const [fat, setFat] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [hint, setHint] = useState('');
  const [scanning, setScanning] = useState(false);
  const [aiNote, setAiNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setType(meal?.type || mealTypeAt(new Date().getHours()));
    setFood(meal?.food ?? '');
    setPortion(meal?.portion ?? '');
    setCalories(meal?.calories ?? null);
    setProtein(meal?.protein ?? null);
    setCarbs(meal?.carbs ?? null);
    setFat(meal?.fat ?? null);
    setDate(meal?.date ?? initialDate ?? todayISO());
    setHint('');
    setAiNote('');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, meal?.id]);

  const scan = async (picked: File | undefined) => {
    if (!picked) return;
    setScanning(true);
    setAiNote('');
    try {
      const image = await compressPhoto(picked, 1024, 0.8);
      const res = await fetch('/api/analyze-food', { method: 'POST', headers: await authJsonHeaders(), body: JSON.stringify({ image, description: hint }) });
      const data = (await res.json().catch(() => ({}))) as AiResult;
      if (!res.ok) throw new Error(data.error || t('hl_ai_failed'));
      const foods = data.foods ?? [];
      const grams = foods.reduce((s, f) => s + (Number(f.estimated_grams) || 0), 0);
      if (foods.length) setFood(foods.map((f) => f.name).filter(Boolean).join(', '));
      if (grams > 0) setPortion(t('hl_grams', { n: Math.round(grams) }));
      setCalories(round(data.total?.calories));
      setProtein(round(data.total?.protein_g));
      setCarbs(round(data.total?.carbs_g));
      setFat(round(data.total?.fat_g));
      setAiNote(t('hl_ai_filled'));
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : t('hl_ai_failed'));
    } finally {
      setScanning(false);
      if (file.current) file.current.value = '';
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!food.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    const values = { type, food: food.trim(), portion: portion.trim() || null, calories, protein, carbs, fat, date };
    const ok = meal ? await actions.update(meal.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (!ok) return;
    if (!meal) toast.success(t('hl_meal_saved'));
    onClose();
  };

  const typeOptions = MEAL_TYPES.map((m) => ({ value: m as string, label: t(MEAL_TYPE_LABEL[m]) }));
  if (!isMealType(type)) typeOptions.push({ value: type, label: type });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={meal ? t('hl_edit_meal') : t('hl_add_meal')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={scanning}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <SegmentedControl label={t('hl_meal_type')} value={type} onChange={setType} options={typeOptions} />

        {!meal && (
          <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" icon="camera" loading={scanning} onClick={() => file.current?.click()}>
                {scanning ? t('hl_ai_scanning') : t('hl_ai_photo')}
              </Button>
              <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void scan(e.target.files?.[0])} />
              <Input value={hint} onChange={(e) => setHint(e.target.value)} placeholder={t('hl_ai_hint_placeholder')} aria-label={t('hl_ai_hint')} className="min-w-0 flex-1" maxLength={200} />
            </div>
            <p className="text-caption text-fg-muted">{t('hl_ai_privacy')}</p>
            {aiNote && (
              <p role="status" className="inline-flex items-center gap-1.5 text-sm text-fg">
                <Icon name="sparkles" size={14} className="text-primary-text" />
                {aiNote}
              </p>
            )}
          </div>
        )}

        <Field label={t('hl_food')} required error={error}>
          <Input value={food} onChange={(e) => { setFood(e.target.value); setError(''); }} placeholder={t('hl_food_placeholder')} autoFocus={!meal} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('hl_portion')}>
            <Input value={portion} onChange={(e) => setPortion(e.target.value)} placeholder={t('hl_portion_placeholder')} />
          </Field>
          <Field label={t('hl_calories')}>
            <NumberInput value={calories} onValueChange={setCalories} min={0} unit={t('hl_kcal')} />
          </Field>
          <Field label={t('hl_protein')}>
            <NumberInput value={protein} onValueChange={setProtein} min={0} decimal unit="g" />
          </Field>
          <Field label={t('hl_carbs')}>
            <NumberInput value={carbs} onValueChange={setCarbs} min={0} decimal unit="g" />
          </Field>
          <Field label={t('hl_fat')}>
            <NumberInput value={fat} onValueChange={setFat} min={0} decimal unit="g" />
          </Field>
          <Field label={t('ui_date')}>
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
        </div>
      </div>
    </Sheet>
  );
}
