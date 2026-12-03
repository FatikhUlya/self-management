'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { DateNavigator } from '@/components/ui/DateNavigator';
import { BarChart } from '@/components/ui/Chart';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { HealthNav } from '@/components/health/HealthNav';
import { MealSheet } from '@/components/health/MealSheet';
import { NutritionSummary, useTargets } from '@/components/health/NutritionSummary';
import { useI18n } from '@/lib/i18n/context';
import { addDays, daysBetween, formatDate, todayISO } from '@/lib/date';
import { formatNumber } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { mealsStore, totals, isMealType, MEAL_TYPES, MEAL_TYPE_LABEL, type Meal } from '@/lib/data/tables/health';

export default function NutritionPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const meals = useTable(mealsStore);
  const actions = useTableActions(mealsStore);
  const { targets } = useTargets();
  const [date, setDate] = useState(today);
  const [editing, setEditing] = useState<Meal | null | undefined>(undefined);

  // /health/nutrition?new=1 opens the form (Quick add from older links).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new')) {
      setEditing(null);
      window.history.replaceState(null, '', '/health/nutrition');
    }
  }, []);

  const n = (v: number) => formatNumber(Math.round(v), locale);
  const ofDay = useMemo(() => meals.items.filter((m) => m.date === date), [meals.items, date]);
  const groups = useMemo(() => {
    const types: string[] = [...MEAL_TYPES, ...Array.from(new Set(ofDay.map((m) => m.type ?? ''))).filter((x) => !isMealType(x))];
    return types
      .map((type) => [type, ofDay.filter((m) => (m.type ?? '') === type).sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))] as const)
      .filter(([, list]) => list.length > 0);
  }, [ofDay]);

  const week = daysBetween(addDays(date, -6), date);
  const perDay = week.map((d) => {
    const list = meals.items.filter((m) => m.date === d);
    return { d, list, sum: totals(list) };
  });
  const logged = perDay.filter((x) => x.list.length > 0);
  const avg = (k: 'calories' | 'protein') => (logged.length ? logged.reduce((s, x) => s + x.sum[k], 0) / logged.length : 0);
  const typeLabel = (type: string) => (isMealType(type) ? t(MEAL_TYPE_LABEL[type]) : type || t('hl_meal_other'));

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_health')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing(null)}>{t('hl_add_meal')}</Button>} />
      <HealthNav />
      <DateNavigator value={date} onChange={(d) => setDate(d > today ? today : d)} />

      {meals.status === 'error' ? (
        <ErrorState description={meals.error?.message} onRetry={() => void mealsStore.reload()} />
      ) : meals.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        <>
          <Card as="section" aria-labelledby="eaten-title">
            <CardHeader title={<span id="eaten-title">{t('hl_eaten')}</span>} />
            <NutritionSummary eaten={totals(ofDay)} />
          </Card>

          {ofDay.length === 0 ? (
            <EmptyState icon="utensils" title={t('hl_meals_empty')} description={t('hl_meals_empty_hint')} action={{ label: t('hl_add_meal'), onClick: () => setEditing(null), icon: 'plus' }} />
          ) : (
            <div className="space-y-5">
              {groups.map(([type, list]) => (
                <ListSection key={type} title={typeLabel(type)} meta={`${n(totals(list).calories)} ${t('hl_kcal')}`}>
                  <List label={typeLabel(type)}>
                    {list.map((m) => (
                      <ListItem
                        key={m.id}
                        title={m.food}
                        meta={[
                          m.portion ? <span key="p">{m.portion}</span> : null,
                          <span key="m">{t('hl_macro_line', { p: n(Number(m.protein) || 0), c: n(Number(m.carbs) || 0), f: n(Number(m.fat) || 0) })}</span>,
                        ].filter(Boolean)}
                        trailing={<span className="text-sm font-medium tabular-nums text-fg">{n(Number(m.calories) || 0)} {t('hl_kcal')}</span>}
                        onClick={() => setEditing(m)}
                        actions={[
                          { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(m) },
                          { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => actions.remove(m.id, t('hl_meal_deleted', { name: m.food })) },
                        ]}
                      />
                    ))}
                  </List>
                </ListSection>
              ))}
            </div>
          )}

          <Card as="section" aria-labelledby="week-title">
            <CardHeader
              title={<span id="week-title">{t('hl_week_calories')}</span>}
              meta={logged.length ? t('hl_avg_line', { kcal: n(avg('calories')), protein: n(avg('protein')) }) : undefined}
            />
            <BarChart
              label={t('hl_week_calories')}
              data={perDay.map(({ d, list, sum }) => ({ key: d, label: formatDate(d, locale, 'weekday'), title: formatDate(d, locale, 'long'), value: list.length ? Math.round(sum.calories) : null }))}
              format={(v) => `${n(v)} ${t('hl_kcal')}`}
              highlight={date}
              target={targets?.calories}
            />
            {targets && <p className="mt-2 text-caption text-fg-muted">{t('hl_target_line_hint', { n: n(targets.calories) })}</p>}
          </Card>
        </>
      )}

      <MealSheet open={editing !== undefined} meal={editing} date={date} onClose={() => setEditing(undefined)} />
    </div>
  );
}
