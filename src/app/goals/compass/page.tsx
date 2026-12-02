'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Textarea } from '@/components/ui/Input';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { GoalsNav } from '@/components/goals/GoalsNav';
import { useT } from '@/lib/i18n/context';
import { useDraft, readDraft } from '@/lib/hooks/useDraft';
import { useTable } from '@/lib/data/store';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';
import { profileStore, COMPASS_FIELDS, type Compass, type CompassField } from '@/lib/data/tables/lifeGoals';

const LABEL: Record<CompassField, [TranslationKey, TranslationKey]> = {
  vision: ['compass_vision', 'compass_vision_hint'],
  mission: ['compass_mission', 'compass_mission_hint'],
  values: ['compass_values', 'compass_values_hint'],
  success: ['compass_success', 'compass_success_hint'],
  contribution: ['compass_contribution', 'compass_contribution_hint'],
};

export default function CompassPage() {
  const t = useT();
  const toast = useToast();
  const profile = useTable(profileStore);
  const rec = profile.items[0] ?? null;
  const data = useMemo(() => (rec?.data && typeof rec.data === 'object' && !Array.isArray(rec.data) ? (rec.data as Record<string, Json>) : {}), [rec]);
  const saved = useMemo(() => Object.fromEntries(COMPASS_FIELDS.map((k) => [k, typeof data[k] === 'string' ? (data[k] as string) : ''])) as Required<Compass>, [data]);
  const [form, setForm] = useState<Required<Compass>>(saved);
  const [filled, setFilled] = useState(false);
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile.status !== 'ready' || filled) return;
    const draft = readDraft<Required<Compass>>('compass');
    const changed = draft && JSON.stringify({ ...saved, ...draft }) !== JSON.stringify(saved);
    setForm(changed ? { ...saved, ...draft } : saved);
    setRestored(Boolean(changed));
    setFilled(true);
  }, [profile.status, filled, saved]);

  const dirty = filled && JSON.stringify(form) !== JSON.stringify(saved);
  const clearDraft = useDraft(filled ? 'compass' : null, form, dirty);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    // Other keys stored in the profile note are kept.
    const next = { ...data, ...Object.fromEntries(COMPASS_FIELDS.map((k) => [k, form[k].trim()])) } as Json;
    try {
      if (rec) await profileStore.update(rec.id, { data: next });
      else await profileStore.add({ kind: 'profile', date: null, title: '', data: next });
      clearDraft();
      setRestored(false);
      setFilled(false);
      toast.success(t('compass_saved'));
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_goals')} />
      <GoalsNav />
      {profile.status === 'error' ? (
        <ErrorState description={profile.error?.message} onRetry={() => void profileStore.reload()} />
      ) : !filled ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <p className="text-sm text-fg-muted">{t('compass_intro')}</p>
          {restored && (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-fg">
              <span className="flex-1">{t('ui_draft_restored')}</span>
              <Button type="button" size="sm" variant="ghost" onClick={() => { clearDraft(); setForm(saved); setRestored(false); }}>{t('ui_discard_draft')}</Button>
            </div>
          )}
          <Card className="space-y-4">
            {COMPASS_FIELDS.map((k) => (
              <Field key={k} label={t(LABEL[k][0])} hint={t(LABEL[k][1])}>
                <Textarea value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} rows={k === 'vision' || k === 'mission' ? 3 : 2} />
              </Field>
            ))}
          </Card>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={saving} disabled={!dirty}>{t('ui_save')}</Button>
          </div>
        </form>
      )}
    </div>
  );
}
