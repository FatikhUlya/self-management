'use client';

// A self-assessment: rate chosen areas 1–5 for a period, with what went
// well and what to grow, each with its reason. Used to add and to edit.
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Checkbox } from '@/components/ui/Checkbox';
import { Rating } from '@/components/ui/Rating';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/lib/i18n/context';
import { addDays, endOfMonth, formatDate, startOfMonth, startOfWeek, todayISO } from '@/lib/date';
import {
  saveAssessment, periodTypeOf, domainLabel, DOMAINS, DOMAIN_STORED_LABEL, PERIOD_TYPES, PERIOD_TYPE_LABEL, RATING_LEVELS, isDomain,
  type DomainEntry, type PeriodType, type Snapshot, type SnapshotDomain,
} from '@/lib/data/tables/self';

const blank = (key: string, label: string): DomainEntry => ({
  domain_key: key, domain_label: label, rating: 3, strength_observation: '', strength_reasoning: '', growth_observation: '', growth_reasoning: '',
});

function periodOf(type: PeriodType, today: string): [string, string] {
  if (type === 'weekly') {
    const start = startOfWeek(today);
    return [start, addDays(start, 6)];
  }
  if (type === 'monthly') return [startOfMonth(today), endOfMonth(today)];
  return [today, today];
}

export function AssessmentForm({ snapshot, domains }: { snapshot?: Snapshot | null; domains?: SnapshotDomain[] }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const today = todayISO();
  const [type, setType] = useState<PeriodType>('monthly');
  const [start, setStart] = useState(() => periodOf('monthly', today)[0]);
  const [end, setEnd] = useState(() => periodOf('monthly', today)[1]);
  const [label, setLabel] = useState('');
  const [entries, setEntries] = useState<DomainEntry[]>([]);
  const [reflection, setReflection] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!snapshot) return;
    setType(periodTypeOf(snapshot));
    setStart(snapshot.period_start);
    setEnd(snapshot.period_end);
    setLabel(snapshot.period_label);
    setReflection(snapshot.overall_reflection ?? '');
    setEntries(
      (domains ?? []).map((d) => ({
        domain_key: d.domain_key,
        domain_label: d.domain_label,
        rating: d.rating,
        strength_observation: d.strength_observation ?? '',
        strength_reasoning: d.strength_reasoning ?? '',
        growth_observation: d.growth_observation ?? '',
        growth_reasoning: d.growth_reasoning ?? '',
      })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot?.id]);

  const autoLabel = useMemo(() => {
    if (type === 'monthly') return t('sf_label_month', { month: formatDate(start, locale, 'month') });
    if (type === 'weekly') return t('sf_label_week', { date: formatDate(start, locale, 'medium') });
    return t('sf_label_range', { start: formatDate(start, locale, 'medium'), end: formatDate(end, locale, 'medium') });
  }, [type, start, end, locale, t]);

  const changeType = (next: PeriodType) => {
    setType(next);
    if (next !== 'custom') {
      const [s, e] = periodOf(next, start || today);
      setStart(s);
      setEnd(e);
    }
  };
  // Old rows may hold areas no longer offered; they stay selectable.
  const offered = [...DOMAINS, ...entries.map((e) => e.domain_key).filter((k) => !isDomain(k))];
  const toggle = (key: string, on: boolean) => {
    setError('');
    setEntries((list) => (on ? [...list, blank(key, isDomain(key) ? DOMAIN_STORED_LABEL[key] : key)] : list.filter((e) => e.domain_key !== key)));
  };
  const patch = (key: string, p: Partial<DomainEntry>) => setEntries((list) => list.map((e) => (e.domain_key === key ? { ...e, ...p } : e)));
  // Areas in the offered order.
  const ordered = offered.map((k) => entries.find((e) => e.domain_key === k)).filter((e): e is DomainEntry => Boolean(e));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ordered.length) {
      setError(t('sf_pick_domain'));
      return;
    }
    if (end < start) {
      toast.error(t('sf_end_before_start'));
      return;
    }
    setSaving(true);
    try {
      await saveAssessment(
        snapshot ?? null,
        { period_type: type, period_label: label.trim() || autoLabel, period_start: start, period_end: end, overall_reflection: reflection.trim() || null },
        ordered.map((x) => ({ ...x, strength_observation: x.strength_observation.trim(), strength_reasoning: x.strength_reasoning.trim(), growth_observation: x.growth_observation.trim(), growth_reasoning: x.growth_reasoning.trim() })),
      );
      toast.success(t('sf_assessment_saved'));
      router.push('/self/assessments');
    } catch {
      toast.error(t('ui_save_failed'));
      setSaving(false);
    }
  };

  const levels = RATING_LEVELS.map((k) => t(k)) as [string, string, string, string, string];

  return (
    <form onSubmit={submit} className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={snapshot ? t('sf_edit_assessment') : t('sf_new_assessment')} back="/self/assessments" />

      <Card className="space-y-4">
        <SegmentedControl label={t('sf_period')} value={type} onChange={changeType} options={PERIOD_TYPES.map((p) => ({ value: p, label: t(PERIOD_TYPE_LABEL[p]) }))} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('sf_period_start')}>
            <DatePicker value={start} onValueChange={(v) => { setStart(v); if (type !== 'custom') setType('custom'); }} showToday={false} />
          </Field>
          <Field label={t('sf_period_end')}>
            <DatePicker value={end} onValueChange={(v) => { setEnd(v); if (type !== 'custom') setType('custom'); }} showToday={false} />
          </Field>
        </div>
        <Field label={t('sf_period_label')} hint={t('sf_period_label_hint')}>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={autoLabel} />
        </Field>
      </Card>

      <Card>
        <fieldset className="space-y-3">
          <legend className="mb-1 text-title-sm text-fg">{t('sf_domains_to_rate')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {offered.map((k) => (
              <Checkbox key={k} checked={entries.some((e) => e.domain_key === k)} onCheckedChange={(on) => toggle(k, on)} label={domainLabel(t, k, entries.find((e) => e.domain_key === k)?.domain_label)} />
            ))}
          </div>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </fieldset>
      </Card>

      {ordered.map((x) => {
        const name = domainLabel(t, x.domain_key, x.domain_label);
        return (
          <Card key={x.domain_key} className="space-y-4">
            <h2 className="text-title-sm text-fg">{name}</h2>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-fg">{t('sf_rating')}</legend>
              <Rating value={x.rating} onChange={(v) => patch(x.domain_key, { rating: v ?? x.rating })} label={t('sf_rating_for', { domain: name })} levels={levels} />
            </fieldset>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <Field label={t('sf_strength_obs')}>
                  <Textarea value={x.strength_observation} onChange={(e) => patch(x.domain_key, { strength_observation: e.target.value })} rows={2} />
                </Field>
                <Field label={t('sf_strength_why')}>
                  <Textarea value={x.strength_reasoning} onChange={(e) => patch(x.domain_key, { strength_reasoning: e.target.value })} rows={2} />
                </Field>
              </div>
              <div className="space-y-3">
                <Field label={t('sf_growth_obs')}>
                  <Textarea value={x.growth_observation} onChange={(e) => patch(x.domain_key, { growth_observation: e.target.value })} rows={2} />
                </Field>
                <Field label={t('sf_growth_why')}>
                  <Textarea value={x.growth_reasoning} onChange={(e) => patch(x.domain_key, { growth_reasoning: e.target.value })} rows={2} />
                </Field>
              </div>
            </div>
          </Card>
        );
      })}

      <Card>
        <Field label={t('sf_overall_reflection')}>
          <Textarea value={reflection} onChange={(e) => setReflection(e.target.value)} rows={4} />
        </Field>
      </Card>

      <div className="flex justify-end gap-2">
        <Button href="/self/assessments" variant="ghost">{t('ui_cancel')}</Button>
        <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
      </div>
    </form>
  );
}
