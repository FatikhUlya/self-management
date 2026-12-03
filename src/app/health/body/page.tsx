'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { LineChart } from '@/components/ui/Chart';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { HealthNav } from '@/components/health/HealthNav';
import { WeightSheet } from '@/components/health/WeightSheet';
import { BodySheet } from '@/components/health/BodySheet';
import { ProfileSheet } from '@/components/health/ProfileSheet';
import { useTargets } from '@/components/health/NutritionSummary';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { addDays, formatDate, todayISO } from '@/lib/date';
import { formatNumber } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  weightLogsStore, bodyStore, bodyData, sizeOf, BODY_SIZES, BODY_SIZE_LABEL, ACTIVITY_LABEL, GOAL_LABEL, GENDER_LABEL,
  ACTIVITY_LEVELS, GOALS, GENDERS, type WeightLog, type LifeRecord,
} from '@/lib/data/tables/health';

type Range = '30' | '90' | '365' | 'all';
const RANGES: Range[] = ['30', '90', '365', 'all'];
const RANGE_LABEL = { '30': 'hl_range_30', '90': 'hl_range_90', '365': 'hl_range_365', all: 'ui_all' } as const;
const has = <T extends string>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);

export default function BodyPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const weights = useTable(weightLogsStore);
  const body = useTable(bodyStore);
  const weightActions = useTableActions(weightLogsStore);
  const bodyActions = useTableActions(bodyStore);
  const { profile, weight, targets } = useTargets();
  const [range, setRange] = usePersistentState<Range>('health:body:range', '90', RANGES);
  const [weighing, setWeighing] = useState<WeightLog | null | undefined>(undefined);
  const [measuring, setMeasuring] = useState<LifeRecord | null | undefined>(undefined);
  const [editingProfile, setEditingProfile] = useState(false);
  const [showAll, setShowAll] = useState(false);

  // /health/body?profile=1 (from "Isi profil" elsewhere) opens the profile.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('profile')) {
      setEditingProfile(true);
      window.history.replaceState(null, '', '/health/body');
    }
  }, []);

  const n = (v: number, digits = 1) => formatNumber(v, locale, digits);
  const logs = useMemo(() => weights.items.slice().sort((a, b) => b.date.localeCompare(a.date)), [weights.items]);
  const from = range === 'all' ? '' : addDays(today, -Number(range));
  const chart = logs.filter((w) => w.date >= from).reverse();
  const month = logs.find((w) => w.date <= addDays(today, -30));
  const change = weight != null && month ? weight - Number(month.weight) : null;
  const measures = useMemo(() => body.items.slice().sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')), [body.items]);

  const profileLine = profile
    ? [
        profile.height ? `${profile.height} cm` : null,
        profile.age ? t('hl_age_n', { n: profile.age }) : null,
        has(GENDERS, profile.gender) ? t(GENDER_LABEL[profile.gender]) : profile.gender,
        has(ACTIVITY_LEVELS, profile.activity_level) ? t(ACTIVITY_LABEL[profile.activity_level]) : profile.activity_level,
        has(GOALS, profile.goal) ? t(GOAL_LABEL[profile.goal]) : profile.goal,
      ].filter(Boolean).join(' · ')
    : '';

  const sizesLine = (r: LifeRecord) => {
    const d = bodyData(r);
    return [
      sizeOf(d.weight) ? `${n(sizeOf(d.weight)!)} kg` : null,
      sizeOf(d.bodyFat) ? t('hl_body_fat_n', { n: n(sizeOf(d.bodyFat)!) }) : null,
      ...BODY_SIZES.map((k) => (sizeOf(d[k]) ? `${t(BODY_SIZE_LABEL[k])} ${n(sizeOf(d[k])!)}` : null)),
    ].filter(Boolean).join(' · ');
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_health')} actions={<Button variant="primary" icon="plus" onClick={() => setWeighing(null)}>{t('hl_add_weight')}</Button>} />
      <HealthNav />

      {weights.status === 'error' || body.status === 'error' ? (
        <ErrorState description={(weights.error ?? body.error)?.message} onRetry={() => void Promise.all([weightLogsStore.reload(), bodyStore.reload()])} />
      ) : weights.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard label={t('hl_weight_now')} value={weight != null ? n(weight) : '—'} unit={weight != null ? 'kg' : undefined} hint={logs[0] ? formatDate(logs[0].date, locale, 'medium') : undefined} />
            <StatCard label={t('hl_change_30')} value={change != null ? `${change > 0 ? '+' : change < 0 ? '−' : ''}${n(Math.abs(change))}` : '—'} unit={change != null ? 'kg' : undefined} />
            <StatCard
              className="col-span-2 sm:col-span-1"
              label={t('hl_daily_target')}
              value={targets ? n(targets.calories, 0) : '—'}
              unit={targets ? t('hl_kcal') : undefined}
              hint={targets ? (targets.custom ? t('hl_own_target') : t('hl_protein_n', { n: n(targets.protein, 0) })) : t('hl_fill_profile')}
            />
          </div>

          <Card as="section" aria-labelledby="weight-title">
            <CardHeader title={<span id="weight-title">{t('hl_weight_trend')}</span>} />
            {logs.length === 0 ? (
              <EmptyState compact icon="scale" title={t('hl_weights_empty')} description={t('hl_weights_empty_hint')} action={{ label: t('hl_add_weight'), onClick: () => setWeighing(null), icon: 'plus' }} />
            ) : (
              <div className="space-y-4">
                <SegmentedControl label={t('hl_range')} value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: t(RANGE_LABEL[r]) }))} />
                {chart.length === 0 ? (
                  <p className="text-sm text-fg-muted">{t('hl_no_weight_in_range')}</p>
                ) : (
                  <LineChart
                    label={t('hl_weight_trend')}
                    data={chart.map((w) => ({ key: w.id, label: formatDate(w.date, locale, 'dayMonth'), title: formatDate(w.date, locale, 'long'), value: Number(w.weight) }))}
                    format={(v) => `${n(v)} kg`}
                  />
                )}
                <List label={t('hl_weight_log')}>
                  {(showAll ? logs : logs.slice(0, 7)).map((w, i) => {
                    const prev = logs[i + 1];
                    const diff = prev ? Number(w.weight) - Number(prev.weight) : null;
                    return (
                      <ListItem
                        key={w.id}
                        title={`${n(Number(w.weight))} kg`}
                        meta={[
                          <span key="d">{formatDate(w.date, locale, 'medium')}</span>,
                          diff ? <span key="x" className="tabular-nums">{`${diff > 0 ? '+' : '−'}${n(Math.abs(diff))} kg`}</span> : null,
                          w.notes ? <span key="n" className="line-clamp-1">{w.notes}</span> : null,
                        ].filter(Boolean)}
                        onClick={() => setWeighing(w)}
                        actions={[
                          { label: t('ui_edit'), icon: 'edit', onSelect: () => setWeighing(w) },
                          { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => weightActions.remove(w.id, t('hl_weight_deleted', { date: formatDate(w.date, locale, 'medium') })) },
                        ]}
                      />
                    );
                  })}
                </List>
                {logs.length > 7 && (
                  <Button variant="ghost" size="sm" onClick={() => setShowAll((s) => !s)}>
                    {showAll ? t('hl_show_less') : t('hl_show_all', { count: logs.length })}
                  </Button>
                )}
              </div>
            )}
          </Card>

          <Card as="section" aria-labelledby="profile-title">
            <CardHeader title={<span id="profile-title">{t('hl_profile')}</span>} meta={<Button size="sm" variant="ghost" icon="edit" onClick={() => setEditingProfile(true)}>{t('ui_edit')}</Button>} />
            <p className="text-sm text-fg">{profileLine || t('hl_profile_empty')}</p>
            {targets && (
              <p className="mt-1 text-sm text-fg-muted">
                {t('hl_targets_line', { kcal: n(targets.calories, 0), p: n(targets.protein, 0), c: n(targets.carbs, 0), f: n(targets.fat, 0) })}
              </p>
            )}
          </Card>

          <section aria-labelledby="measure-title" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="measure-title" className="text-title-sm text-fg">{t('hl_measurements')}</h2>
              <Button size="sm" variant="secondary" icon="ruler" onClick={() => setMeasuring(null)}>{t('hl_add_body')}</Button>
            </div>
            {body.status !== 'ready' ? (
              <SkeletonList rows={2} label={t('ui_loading')} />
            ) : measures.length === 0 ? (
              <EmptyState compact icon="ruler" title={t('hl_measurements_empty')} description={t('hl_measurements_empty_hint')} />
            ) : (
              <List label={t('hl_measurements')}>
                {measures.map((r) => {
                  const d = bodyData(r);
                  return (
                    <ListItem
                      key={r.id}
                      leading={
                        typeof d.photo === 'string' && d.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={d.photo} alt="" className="h-12 w-12 rounded-md border border-border object-cover" />
                        ) : undefined
                      }
                      title={r.date ? formatDate(r.date, locale, 'medium') : t('hl_no_date')}
                      meta={[
                        <span key="s">{sizesLine(r) || t('hl_photo_only')}</span>,
                        typeof d.notes === 'string' && d.notes ? <span key="n" className="line-clamp-1 w-full">{d.notes}</span> : null,
                      ].filter(Boolean)}
                      onClick={() => setMeasuring(r)}
                      actions={[
                        { label: t('ui_edit'), icon: 'edit', onSelect: () => setMeasuring(r) },
                        { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => bodyActions.remove(r.id, t('hl_body_deleted')) },
                      ]}
                    />
                  );
                })}
              </List>
            )}
          </section>
        </>
      )}

      <WeightSheet open={weighing !== undefined} log={weighing} onClose={() => setWeighing(undefined)} />
      <BodySheet open={measuring !== undefined} record={measuring} onClose={() => setMeasuring(undefined)} />
      <ProfileSheet open={editingProfile} profile={profile} weight={weight} onClose={() => setEditingProfile(false)} />
    </div>
  );
}
