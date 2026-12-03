'use client';

// Height, age, activity and goal: what the daily calorie and protein
// targets are computed from. A calorie number of one's own overrides the formula.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { NumberInput } from '@/components/ui/NumberInput';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/lib/i18n/context';
import { formatNumber } from '@/lib/format';
import {
  healthProfileStore, targetsOf, ACTIVITY_LEVELS, ACTIVITY_LABEL, GOALS, GOAL_LABEL, GENDERS, GENDER_LABEL,
  type HealthProfile,
} from '@/lib/data/tables/health';

interface ProfileSheetProps {
  open: boolean;
  onClose: () => void;
  profile?: HealthProfile;
  /** Latest weight, for the preview. */
  weight: number | null;
}

export function ProfileSheet({ open, onClose, profile, weight }: ProfileSheetProps) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [height, setHeight] = useState<number | null>(null);
  const [age, setAge] = useState<number | null>(null);
  const [gender, setGender] = useState('');
  const [activity, setActivity] = useState('');
  const [goal, setGoal] = useState('');
  const [own, setOwn] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setHeight(profile?.height ?? null);
    setAge(profile?.age ?? null);
    setGender(profile?.gender ?? '');
    setActivity(profile?.activity_level ?? '');
    setGoal(profile?.goal ?? '');
    setOwn(profile?.meal_goal_calories ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, profile?.id]);

  const values = { height, age, gender: gender || null, activity_level: activity || null, goal: goal || null, meal_goal_calories: own };
  const preview = targetsOf({ id: '', created_at: null, updated_at: null, ...values }, weight);
  const formula = targetsOf({ id: '', created_at: null, updated_at: null, ...values, meal_goal_calories: null }, weight);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (profile) await healthProfileStore.update(profile.id, values);
      else await healthProfileStore.add(values);
      toast.success(t('hl_profile_saved'));
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const n = (v: number) => formatNumber(v, locale);
  // Old values outside the lists stay selectable.
  const withOld = (opts: { value: string; label: string }[], v: string) => (v && !opts.some((o) => o.value === v) ? [...opts, { value: v, label: v }] : opts);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('hl_profile')}
      description={t('hl_profile_hint')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('hl_height')}>
            <NumberInput value={height} onValueChange={setHeight} min={50} max={250} unit="cm" autoFocus />
          </Field>
          <Field label={t('hl_age')}>
            <NumberInput value={age} onValueChange={setAge} min={1} max={120} unit={t('hl_years')} />
          </Field>
        </div>
        <SegmentedControl label={t('hl_gender')} value={gender} onChange={setGender} options={withOld(GENDERS.map((g) => ({ value: g as string, label: t(GENDER_LABEL[g]) })), gender)} />
        <Field label={t('hl_activity')}>
          <Select value={activity} onChange={(e) => setActivity(e.target.value)} placeholder={t('ui_select_placeholder')} options={withOld(ACTIVITY_LEVELS.map((a) => ({ value: a as string, label: t(ACTIVITY_LABEL[a]) })), activity)} />
        </Field>
        <SegmentedControl label={t('hl_goal')} value={goal} onChange={setGoal} options={withOld(GOALS.map((g) => ({ value: g as string, label: t(GOAL_LABEL[g]) })), goal)} />

        <div className="rounded-lg bg-surface-2 p-3 text-sm" role="status">
          {formula ? (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
              <dt className="text-fg-muted">BMR</dt><dd className="text-right tabular-nums text-fg">{n(formula.bmr ?? 0)} {t('hl_kcal')}</dd>
              <dt className="text-fg-muted">TDEE</dt><dd className="text-right tabular-nums text-fg">{n(formula.tdee ?? 0)} {t('hl_kcal')}</dd>
              <dt className="text-fg-muted">{t('hl_target_formula')}</dt><dd className="text-right tabular-nums font-medium text-fg">{n(formula.calories)} {t('hl_kcal')}</dd>
              <dt className="text-fg-muted">{t('hl_protein')}</dt><dd className="text-right tabular-nums text-fg">{n(formula.protein)} g</dd>
            </dl>
          ) : (
            <p className="text-fg-muted">{weight ? t('hl_profile_incomplete') : t('hl_profile_need_weight')}</p>
          )}
        </div>

        <Field label={t('hl_own_calories')} hint={t('hl_own_calories_hint')}>
          <NumberInput value={own} onValueChange={setOwn} min={0} max={10000} unit={t('hl_kcal')} />
        </Field>
        {preview?.custom && <p className="text-sm text-fg-muted">{t('hl_own_calories_used', { n: n(preview.calories) })}</p>}
      </div>
    </Sheet>
  );
}
