'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Textarea } from '@/components/ui/Input';
import { NumberInput } from '@/components/ui/NumberInput';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { Icon } from '@/components/ui/Icon';
import { SaveBar, saveBarForm } from '@/components/ui/SaveBar';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { PrinciplesCheck } from '@/components/journal/PrinciplesCheck';
import { ReviewsNav } from '@/components/reviews/ReviewsNav';
import { ReviewStats } from '@/components/reviews/ReviewStats';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { useDraft, readDraft } from '@/lib/hooks/useDraft';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { isValidISODate, todayISO } from '@/lib/date';
import { getPeriod, shiftPeriod, type PeriodType } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import { principlesStore, principlesForReview } from '@/lib/data/tables/principles';
import type { Json } from '@/lib/supabase/types';
import {
  reviewsStore, reviewOf, answersOf, archiveOf, saveReview, ANSWER_KEYS, ANSWER_LABEL, WEEK_KEYS, OLD_ANSWER_LABEL, REVIEW_TYPES,
  type AnswerKey, type Answers, type ReviewType,
} from '@/lib/data/tables/reviews';

interface Form {
  score: number | null;
  answers: Answers;
}

const same = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);
const NEXT_LABEL = { week: 'rv_next_week', month: 'rv_next_month', quarter: 'rv_next_quarter', year: 'rv_next_year' } as const;

const WEEK_LABEL = { wins: 'rv_week_wins', change: 'rv_week_change', focus: 'rv_week_focus' } as const;
const isWeekKey = (k: AnswerKey): k is (typeof WEEK_KEYS)[number] => (WEEK_KEYS as readonly string[]).includes(k);
const wrote = (f: Form, keys: readonly string[]) => keys.some((k) => f.answers[k]?.trim());

export default function ReviewPeriodPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const reviews = useTable(reviewsStore);
  const [type, setType] = usePersistentState<ReviewType>('reviews:period', 'week', REVIEW_TYPES);
  const [anchor, setAnchor] = useState(today);
  const range = getPeriod(type, anchor, locale);
  const key = `${type}:${range.start}`;
  const review = reviewOf(reviews.items, type, range.start);
  const saved = useMemo<Form>(() => ({ score: review?.score ?? null, answers: answersOf(review) }), [review]);
  const [form, setForm] = useState<Form>(saved);
  const [filledFor, setFilledFor] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Period whose optional questions were opened by hand. */
  const [moreFor, setMoreFor] = useState<string | null>(null);

  // Links from the history carry ?type=&date=.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const ty = q.get('type') as ReviewType | null;
    const d = q.get('date');
    if (ty && (REVIEW_TYPES as readonly string[]).includes(ty)) setType(ty);
    if (d && isValidISODate(d)) setAnchor(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (reviews.status !== 'ready' || filledFor === key) return;
    const draft = readDraft<Form>(`review:${key}`);
    const merged = draft ? { score: draft.score ?? saved.score, answers: { ...saved.answers, ...draft.answers } } : saved;
    const useIt = draft && !same(merged, saved);
    setForm(useIt ? merged : saved);
    setRestored(Boolean(useIt));
    setFilledFor(key);
  }, [reviews.status, key, filledFor, saved]);

  const dirty = filledFor === key && !same(form, saved);
  const clearDraft = useDraft(filledFor === key ? `review:${key}` : null, form, dirty);
  const setAnswer = (k: string, v: string) => setForm((f) => ({ ...f, answers: { ...f.answers, [k]: v } }));

  const move = (nt: PeriodType, a: string) => {
    setType(nt as ReviewType);
    setAnchor(a);
    window.history.replaceState(null, '', '/reviews');
  };

  const discard = () => {
    clearDraft();
    setForm(saved);
    setRestored(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    // Every answer kept, also those of questions no longer asked.
    const answers: Record<string, string> = {};
    for (const [k, v] of Object.entries(form.answers)) if (v.trim()) answers[k] = v.trim();
    try {
      await saveReview(type, anchor, { score: form.score, answers: answers as Json });
      clearDraft();
      setRestored(false);
      setFilledFor(null);
      toast.success(t('rv_saved'));
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const previous = reviewOf(reviews.items, type, getPeriod(type, shiftPeriod(type, anchor, -1)).start);
  const lastFocus = previous ? answersOf(previous).focus : undefined;
  const oldKeys = Object.keys(saved.answers).filter((k) => !(ANSWER_KEYS as readonly string[]).includes(k));
  const archive = review ? archiveOf(review) : null;
  const future = range.start > today;
  const week = type === 'week';
  // The week asks three questions; the others open on request, or when one holds an answer.
  const otherKeys = ANSWER_KEYS.filter((k) => (week ? !isWeekKey(k) : k !== 'change' || wrote(saved, ['change'])));
  const showOthers = !week || moreFor === key || saved.score != null || form.score != null || wrote(saved, otherKeys) || wrote(form, otherKeys);
  const question = (k: AnswerKey, label: string) => (
    <Field key={k} label={label} hint={k === 'stop' || k === 'continue' || k === 'start' ? t(`rv_hint_${k}`) : undefined}>
      <Textarea value={form.answers[k] ?? ''} onChange={(e) => setAnswer(k, e.target.value)} rows={k === 'notes' || k === 'wins' ? 3 : 2} />
    </Field>
  );
  const hasPrinciples = principlesForReview(useTable(principlesStore).items, type).length > 0;

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_reviews')} />
      <ReviewsNav />
      <PeriodNavigator types={[...REVIEW_TYPES]} type={type} anchor={anchor} onChange={move} />

      {reviews.status === 'error' ? (
        <ErrorState description={reviews.error?.message} onRetry={() => void reviewsStore.reload()} />
      ) : reviews.status !== 'ready' || filledFor !== key ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        <>
          {future ? (
            <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('rv_future')}</p>
          ) : (
            <ReviewStats range={range} today={today} title={week ? t('rv_step_numbers') : undefined} />
          )}

          <form onSubmit={submit} className={cn('space-y-5', saveBarForm)} aria-label={t('rv_form_label', { period: range.label })}>
            {restored && (
              <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-fg">
                <span className="flex-1">{t('ui_draft_restored')}</span>
                <Button type="button" size="sm" variant="ghost" onClick={discard}>{t('ui_discard_draft')}</Button>
              </div>
            )}
            {lastFocus && (
              <p className="whitespace-pre-wrap rounded-md bg-primary-soft px-3 py-2 text-sm text-primary-text">
                {t('rv_last_focus', { text: lastFocus })}
              </p>
            )}

            {week && (
              <Card as="section" className="space-y-4" aria-labelledby="rv-three">
                <h2 id="rv-three" className="text-base font-medium text-fg">{t('rv_step_questions')}</h2>
                {WEEK_KEYS.map((k) => question(k, t(WEEK_LABEL[k])))}
              </Card>
            )}

            {!showOthers && (
              <button
                type="button"
                onClick={() => setMoreFor(key)}
                className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-dashed border-border-strong/40 px-4 py-2 text-left hover:bg-surface-2"
              >
                <Icon name="plus" size={20} className="shrink-0 text-fg-muted" />
                <span className="min-w-0">
                  <span className="block text-base font-medium text-fg">{t('rv_more')}</span>
                  <span className="block text-sm text-fg-muted">{t('rv_more_hint')}</span>
                </span>
              </button>
            )}
            {showOthers && <Card as="section" className="space-y-4">
              {week && <h2 className="text-base font-medium text-fg">{t('rv_more')}</h2>}
              <Field label={t('rv_score')} hint={t('rv_score_hint')}>
                <NumberInput value={form.score} onValueChange={(v) => setForm((f) => ({ ...f, score: v }))} min={1} max={10} unit="/10" className="w-32" />
              </Field>
              {otherKeys.map((k) => question(k, k === 'focus' ? t(NEXT_LABEL[type]) : t(ANSWER_LABEL[k])))}
            </Card>}

            {!future && hasPrinciples && (
              <Card as="section" aria-label={t('rv_principles')}>
                <PrinciplesCheck date={range.end} period={{ type, title: t('rv_principles') }} />
              </Card>
            )}

            {oldKeys.length > 0 && (
              <Card as="section" className="space-y-4" aria-labelledby="rv-old">
                <div>
                  <h2 id="rv-old" className="text-base font-medium text-fg">{t('rv_old_answers')}</h2>
                  <p className="text-sm text-fg-muted">{t('rv_old_answers_hint')}</p>
                </div>
                {oldKeys.map((k) => (
                  <Field key={k} label={OLD_ANSWER_LABEL[k] ? t(OLD_ANSWER_LABEL[k]) : k}>
                    <Textarea value={form.answers[k] ?? ''} onChange={(e) => setAnswer(k, e.target.value)} rows={2} />
                  </Field>
                ))}
              </Card>
            )}

            {archive?.ai && (
              <details className="rounded-md border border-border bg-surface">
                <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-fg-muted">{t('rv_ai_archive')}</summary>
                <p className="whitespace-pre-wrap break-words border-t border-border px-4 py-3 text-sm text-fg">{archive.ai}</p>
              </details>
            )}

            <SaveBar dirty={dirty} saving={saving} />
          </form>
        </>
      )}
    </div>
  );
}
