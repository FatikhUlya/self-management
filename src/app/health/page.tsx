'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { DateNavigator } from '@/components/ui/DateNavigator';
import { List, ListItem } from '@/components/ui/ListItem';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { DayChecks } from '@/components/habits/DayChecks';
import { HealthNav } from '@/components/health/HealthNav';
import { MealSheet } from '@/components/health/MealSheet';
import { WeightSheet } from '@/components/health/WeightSheet';
import { CardioSheet } from '@/components/health/CardioSheet';
import { NutritionSummary } from '@/components/health/NutritionSummary';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { formatNumber } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import {
  mealsStore, workoutsStore, weightLogsStore, exercisesStore, setsStore, totals, latestWeight, isStrength, isCardioType,
  exercisesByWorkout, readActiveSession, CARDIO_LABEL, type Workout,
} from '@/lib/data/tables/health';

export default function HealthTodayPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const meals = useTable(mealsStore);
  const workouts = useTable(workoutsStore);
  const weights = useTable(weightLogsStore);
  const exercises = useTable(exercisesStore);
  const sets = useTable(setsStore);
  const [date, setDate] = useState(today);
  const [adding, setAdding] = useState<'meal' | 'weight' | 'cardio' | null>(null);
  const [inSession, setInSession] = useState(false);
  useEffect(() => setInSession(readActiveSession() !== null), []);

  const n = (v: number, d = 0) => formatNumber(v, locale, d);
  const ofDay = useMemo(() => meals.items.filter((m) => m.date === date), [meals.items, date]);
  const trained = useMemo(() => workouts.items.filter((w) => w.date === date), [workouts.items, date]);
  const byWorkout = useMemo(() => exercisesByWorkout(exercises.items, sets.items), [exercises.items, sets.items]);
  const weightOfDay = weights.items.find((w) => w.date === date);
  const latest = latestWeight(weights.items.filter((w) => w.date <= date));
  const name = (w: Workout) => (isStrength(w) ? w.program || w.type || t('hl_strength') : isCardioType(w.activity) ? t(CARDIO_LABEL[w.activity]) : w.activity || w.program || t('hl_cardio'));
  const failed = [meals, workouts, weights].find((s) => s.status === 'error');

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_health')} actions={<Button variant="primary" icon="plus" onClick={() => setAdding('meal')}>{t('hl_add_meal')}</Button>} />
      <HealthNav />
      <DateNavigator value={date} onChange={(d) => setDate(d > today ? today : d)} />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => void Promise.all([mealsStore.reload(), workoutsStore.reload(), weightLogsStore.reload()])} />
      ) : meals.status !== 'ready' || workouts.status !== 'ready' || weights.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card as="section" aria-labelledby="food-title" className="lg:col-span-2">
            <CardHeader
              title={<span id="food-title">{t('hl_eaten')}</span>}
              meta={<Button size="sm" variant="ghost" href="/health/nutrition" icon="arrowRight">{t('hl_meals_n', { count: ofDay.length })}</Button>}
            />
            <NutritionSummary eaten={totals(ofDay)} />
          </Card>

          <Card as="section" aria-labelledby="train-title">
            <CardHeader title={<span id="train-title">{t('hl_tab_workout')}</span>} />
            {trained.length === 0 ? (
              <p className="text-sm text-fg-muted">{date === today ? t('hl_no_workout_today') : t('hl_no_workout_day')}</p>
            ) : (
              <List label={t('hl_tab_workout')}>
                {trained.map((w) => {
                  const done = byWorkout.get(w.id) ?? [];
                  return (
                    <ListItem
                      key={w.id}
                      title={name(w)}
                      meta={[
                        w.minutes ? <span key="m">{t('hl_minutes_n', { n: w.minutes })}</span> : null,
                        isStrength(w) && done.length ? <span key="e" className="line-clamp-1">{done.map((e) => e.name).join(', ')}</span> : null,
                      ].filter(Boolean)}
                    />
                  );
                })}
              </List>
            )}
            {date === today && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon="play" href="/health/workout">{inSession ? t('hl_continue_session') : t('hl_start_workout')}</Button>
                <Button size="sm" variant="ghost" icon="activity" onClick={() => setAdding('cardio')}>{t('hl_add_cardio')}</Button>
              </div>
            )}
          </Card>

          <Card as="section" aria-labelledby="weight-title">
            <CardHeader title={<span id="weight-title">{t('hl_weight')}</span>} meta={<Button size="sm" variant="ghost" href="/health/body" icon="arrowRight">{t('hl_tab_body')}</Button>} />
            {latest ? (
              <p className="text-title tabular-nums text-fg">
                {n(Number(latest.weight), 1)} <span className="text-base font-normal text-fg-muted">kg</span>
              </p>
            ) : (
              <p className="text-sm text-fg-muted">{t('hl_weights_empty')}</p>
            )}
            {latest && <p className="text-sm text-fg-muted">{weightOfDay ? t('hl_weighed_today') : t('hl_last_weighed', { date: formatDate(latest.date, locale, 'medium') })}</p>}
            {date === today && !weightOfDay && (
              <Button size="sm" variant="secondary" icon="scale" className="mt-3" onClick={() => setAdding('weight')}>{t('hl_add_weight')}</Button>
            )}
          </Card>

          <Card as="section" aria-label={t('jr_water')} className="lg:col-span-2">
            <DayChecks date={date} only="water" />
          </Card>
        </div>
      )}

      <MealSheet open={adding === 'meal'} date={date} onClose={() => setAdding(null)} />
      <WeightSheet open={adding === 'weight'} onClose={() => setAdding(null)} />
      <CardioSheet open={adding === 'cardio'} onClose={() => setAdding(null)} />
    </div>
  );
}
