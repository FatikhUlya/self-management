'use client';

// Eaten vs daily target for one day: calories and the three macros.
import Link from 'next/link';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useI18n } from '@/lib/i18n/context';
import { formatNumber } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { healthProfileStore, weightLogsStore, latestWeight, targetsOf, type Macros } from '@/lib/data/tables/health';

/** The daily targets from the profile and the latest weight (null until known). */
export function useTargets() {
  const profile = useTable(healthProfileStore);
  const weights = useTable(weightLogsStore);
  const weight = latestWeight(weights.items);
  return {
    profile: profile.items[0],
    weight: weight ? Number(weight.weight) : null,
    targets: targetsOf(profile.items[0], weight ? Number(weight.weight) : null),
    ready: profile.status === 'ready' && weights.status === 'ready',
  };
}

export function NutritionSummary({ eaten }: { eaten: Macros }) {
  const { t, locale } = useI18n();
  const { targets, ready } = useTargets();
  const n = (v: number) => formatNumber(Math.round(v), locale);
  const over = targets ? eaten.calories > targets.calories : false;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-title text-fg tabular-nums">
          {n(eaten.calories)}
          <span className="text-base font-normal text-fg-muted"> {targets ? `/ ${n(targets.calories)} ${t('hl_kcal')}` : t('hl_kcal')}</span>
        </p>
        {targets ? (
          <>
            <ProgressBar value={Math.min(eaten.calories, targets.calories)} max={targets.calories} label={t('hl_calories')} hideLabel tone={over ? 'warning' : 'primary'} className="mt-2" />
            <p className="mt-1 text-sm text-fg-muted">
              {over ? t('hl_over_target', { n: n(eaten.calories - targets.calories) }) : t('hl_left_target', { n: n(targets.calories - eaten.calories) })}
              {targets.custom ? ` · ${t('hl_own_target')}` : ''}
            </p>
          </>
        ) : ready ? (
          <p className="mt-1 text-sm text-fg-muted">
            {t('hl_no_target')}{' '}
            <Link href="/health/body?profile=1" className="font-medium text-primary-text underline-offset-2 hover:underline">{t('hl_fill_profile')}</Link>
          </p>
        ) : null}
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {([
          ['protein', 'hl_protein'],
          ['carbs', 'hl_carbs'],
          ['fat', 'hl_fat'],
        ] as const).map(([k, label]) => {
          const goal = targets?.[k] ?? 0;
          return (
            <div key={k} className="min-w-0 space-y-1">
              <dt className="text-caption text-fg-muted">{t(label)}</dt>
              <dd className="space-y-1 text-sm font-medium tabular-nums text-fg">
                <span className="block">{n(eaten[k])}{goal ? <span className="font-normal text-fg-muted"> / {n(goal)} g</span> : ' g'}</span>
                {goal > 0 && <ProgressBar value={Math.min(eaten[k], goal)} max={goal} label={t(label)} hideLabel />}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
