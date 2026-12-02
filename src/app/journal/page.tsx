'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { Rating } from '@/components/ui/Rating';
import { DateNavigator } from '@/components/ui/DateNavigator';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { JournalNav } from '@/components/journal/JournalNav';
import { DailyChecksCard } from '@/components/journal/DailyChecksCard';
import { PrinciplesCheck } from '@/components/journal/PrinciplesCheck';
import { useI18n } from '@/lib/i18n/context';
import { useDraft, readDraft } from '@/lib/hooks/useDraft';
import { addDays, formatDate, isValidISODate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';
import { journalsStore, journalOn, legacyLines, saveJournal, wellbeingOf, type Journal } from '@/lib/data/tables/journals';

interface Form {
  mood: number | null;
  energy: number | null;
  gratitude_1: string;
  gratitude_2: string;
  gratitude_3: string;
  win: string;
  reflection: string;
  next_action: string;
  drains: string;
  stress: string;
  helpers: string;
  day_score: number | null;
  day_note: string;
}

function formOf(j: Journal | null): Form {
  const w = wellbeingOf(j);
  return {
    mood: j?.mood ?? null,
    energy: j?.energy ?? null,
    gratitude_1: j?.gratitude_1 ?? '',
    gratitude_2: j?.gratitude_2 ?? '',
    gratitude_3: j?.gratitude_3 ?? '',
    win: j?.win ?? '',
    reflection: j?.reflection ?? '',
    next_action: j?.next_action ?? '',
    drains: w.drains ?? '',
    stress: w.stress ?? '',
    helpers: w.helpers ?? '',
    day_score: j?.day_score ?? null,
    day_note: j?.day_note ?? '',
  };
}

const same = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);
const PROMPTS: TranslationKey[] = ['jr_prompt_1', 'jr_prompt_2', 'jr_prompt_3', 'jr_prompt_4', 'jr_prompt_5'];

export default function JournalEntryPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const journals = useTable(journalsStore);
  const entry = journalOn(journals.items, date);
  const saved = useMemo(() => formOf(entry), [entry]);
  const [form, setForm] = useState<Form>(saved);
  const [filledFor, setFilledFor] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);

  // Links from the archive and the home page carry ?date=.
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get('date');
    if (d && isValidISODate(d) && d <= today) setDate(d);
  }, [today]);

  const changeDate = (d: string) => {
    const next = d > today ? today : d;
    setDate(next);
    window.history.replaceState(null, '', next === today ? '/journal' : `/journal?date=${next}`);
  };

  // Fill the form once per day shown: saved entry, or the unsaved draft.
  useEffect(() => {
    if (journals.status !== 'ready') return;
    if (filledFor === date) return;
    const draft = readDraft<Form>(`journal:${date}`);
    const useIt = draft && !same({ ...saved, ...draft }, saved);
    setForm(useIt ? { ...saved, ...draft } : saved);
    setRestored(Boolean(useIt));
    setFilledFor(date);
  }, [journals.status, date, filledFor, saved]);

  const dirty = filledFor === date && !same(form, saved);
  const clearDraft = useDraft(filledFor === date ? `journal:${date}` : null, form, dirty);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const discard = () => {
    clearDraft();
    setForm(saved);
    setRestored(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const text = (s: string) => s.trim() || null;
    const base = entry?.wellbeing && typeof entry.wellbeing === 'object' && !Array.isArray(entry.wellbeing) ? entry.wellbeing : {};
    const wellbeing = { ...base, drains: form.drains.trim(), stress: form.stress.trim(), helpers: form.helpers.trim() } as Json;
    try {
      await saveJournal(date, {
        mood: form.mood,
        energy: form.energy,
        gratitude_1: text(form.gratitude_1),
        gratitude_2: text(form.gratitude_2),
        gratitude_3: text(form.gratitude_3),
        win: text(form.win),
        reflection: text(form.reflection),
        next_action: text(form.next_action),
        wellbeing,
        day_score: form.day_score,
        day_note: text(form.day_note),
      });
      clearDraft();
      setRestored(false);
      setFilledFor(null); // refill from what was saved
      toast.success(t('jr_saved'));
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const yesterday = journalOn(journals.items, addDays(date, -1));
  const prompt = PROMPTS[Number(date.replace(/-/g, '')) % PROMPTS.length];
  const legacy = entry ? legacyLines(entry) : [];
  const moodLevels: [string, string, string, string, string] = [t('jr_level_1'), t('jr_level_2'), t('jr_level_3'), t('jr_level_4'), t('jr_level_5')];
  const energyLevels: [string, string, string, string, string] = [t('jr_energy_1'), t('jr_energy_2'), t('jr_energy_3'), t('jr_energy_4'), t('jr_energy_5')];

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_journal')} />
      <JournalNav />
      <DateNavigator value={date} onChange={changeDate} />

      {journals.status === 'error' ? (
        <ErrorState description={journals.error?.message} onRetry={() => void journalsStore.reload()} />
      ) : journals.status !== 'ready' || filledFor !== date ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <form onSubmit={submit} className="space-y-5" aria-label={t('jr_form_label', { date: formatDate(date, locale, 'long') })}>
            {restored && (
              <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-fg">
                <span className="flex-1">{t('ui_draft_restored')}</span>
                <Button type="button" size="sm" variant="ghost" onClick={discard}>{t('ui_discard_draft')}</Button>
              </div>
            )}
            {yesterday?.next_action && (
              <p className="rounded-md bg-primary-soft px-3 py-2 text-sm text-primary-text">
                {t('jr_yesterday_focus', { text: yesterday.next_action })}
              </p>
            )}

            <Card as="section" className="space-y-4">
              <Field label={t('jr_mood')}>
                <Rating label={t('jr_mood')} value={form.mood} onChange={(v) => set('mood', v)} levels={moodLevels} />
              </Field>
              <Field label={t('jr_energy')}>
                <Rating label={t('jr_energy')} value={form.energy} onChange={(v) => set('energy', v)} levels={energyLevels} />
              </Field>
            </Card>

            <Card as="section" className="space-y-4">
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium text-fg">{t('jr_gratitude')}</legend>
                <Input aria-label={t('jr_gratitude_n', { n: 1 })} value={form.gratitude_1} onChange={(e) => set('gratitude_1', e.target.value)} placeholder="1." />
                <Input aria-label={t('jr_gratitude_n', { n: 2 })} value={form.gratitude_2} onChange={(e) => set('gratitude_2', e.target.value)} placeholder="2." />
                <Input aria-label={t('jr_gratitude_n', { n: 3 })} value={form.gratitude_3} onChange={(e) => set('gratitude_3', e.target.value)} placeholder="3." />
              </fieldset>
              <Field label={t('jr_win')}>
                <Textarea value={form.win} onChange={(e) => set('win', e.target.value)} rows={2} />
              </Field>
              <Field label={t('jr_reflection')} hint={t(prompt)}>
                <Textarea value={form.reflection} onChange={(e) => set('reflection', e.target.value)} rows={5} />
              </Field>
              <Field label={t('jr_next')}>
                <Input value={form.next_action} onChange={(e) => set('next_action', e.target.value)} />
              </Field>
            </Card>

            <Card as="section" className="space-y-4" aria-labelledby="wellbeing-title">
              <h2 id="wellbeing-title" className="text-base font-semibold text-fg">{t('jr_wellbeing')}</h2>
              <Field label={t('jr_drains')}>
                <Textarea value={form.drains} onChange={(e) => set('drains', e.target.value)} rows={2} />
              </Field>
              <Field label={t('jr_stress')}>
                <Textarea value={form.stress} onChange={(e) => set('stress', e.target.value)} rows={2} />
              </Field>
              <Field label={t('jr_helpers')}>
                <Textarea value={form.helpers} onChange={(e) => set('helpers', e.target.value)} rows={2} />
              </Field>
            </Card>

            <Card as="section" className="space-y-4" aria-labelledby="eval-title">
              <h2 id="eval-title" className="text-base font-semibold text-fg">{t('jr_evaluation')}</h2>
              <Field label={t('jr_day_score')}>
                <Rating label={t('jr_day_score')} value={form.day_score} onChange={(v) => set('day_score', v)} levels={moodLevels} />
              </Field>
              <Field label={t('jr_day_note')}>
                <Textarea value={form.day_note} onChange={(e) => set('day_note', e.target.value)} rows={3} />
              </Field>
              <PrinciplesCheck date={date} />
            </Card>

            {legacy.length > 0 && (
              <details className="rounded-md border border-border bg-surface">
                <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-fg-muted">{t('jr_legacy')}</summary>
                <dl className="space-y-2 border-t border-border px-4 py-3 text-sm">
                  {legacy.map((l, i) => (
                    <div key={i}>
                      <dt className="text-fg-muted">{l.label}</dt>
                      <dd className="whitespace-pre-wrap break-words text-fg">{l.value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}

            {/* Right padding on phones keeps Save clear of the quick-add button. */}
            <div className="sticky bottom-20 z-10 flex items-center justify-end gap-3 rounded-lg border border-border bg-surface/95 p-3 pr-20 shadow-md lg:bottom-4 lg:pr-3">
              <span className="mr-auto text-sm text-fg-muted" aria-live="polite">
                {dirty ? t('jr_unsaved') : entry ? t('jr_saved_state') : ''}
              </span>
              <Button type="submit" variant="primary" loading={saving} disabled={!dirty}>
                {t('ui_save')}
              </Button>
            </div>
          </form>

          {/* Checks first on phones: they are tapped most often. */}
          <div className="order-first space-y-5 lg:order-none">
            <DailyChecksCard date={date} />
          </div>
        </div>
      )}
    </div>
  );
}
