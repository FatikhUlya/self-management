'use client';

// The one lime card of a Keuangan screen. It answers "how much can I still
// spend?": what is left of the budgets, a fair amount per day for the days
// left, and whether spending runs ahead of the calendar. Without a budget it
// shows income minus spending instead.
import { Button } from '@/components/ui/Button';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { useI18n } from '@/lib/i18n/context';
import { formatMoney, formatSignedMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BudgetPace, PaceStatus } from '@/lib/data/tables/money';
import type { TranslationKey } from '@/lib/i18n/id';

const TICKS = 36;
const PACE_LABEL: Record<PaceStatus, TranslationKey> = { on_track: 'fin_pace_on_track', fast: 'fin_pace_fast', over: 'fin_pace_over' };

export interface LeftToSpendHeroProps {
  /** Which budget this is (budgetTitle). */
  title?: string;
  /** Budgets of the shown period added up; null when there is none. */
  pace: BudgetPace | null;
  /** Income minus spending in the shown period (used without a budget). */
  net: number;
  /** "Des", "Mg49": the shown period, short. */
  periodShort: string;
  /** Where to set a budget (shown only without a budget). */
  budgetHref?: string;
  className?: string;
}

export function LeftToSpendHero({ title, pace, net, periodShort, budgetHref, className }: LeftToSpendHeroProps) {
  const { t, locale } = useI18n();
  const money = (n: number) => formatMoney(n, locale);

  const shell = cn(
    'relative isolate overflow-hidden rounded-xl bg-gradient-to-br from-accent to-accent-light p-5 text-accent-fg shadow-sm md:p-6',
    className,
  );
  const glass = (
    <>
      <span aria-hidden="true" className="absolute -right-8 -top-10 -z-10 h-44 w-44 rotate-12 rounded-[32px] border border-surface/50 bg-surface/25" />
      <span aria-hidden="true" className="absolute right-12 top-6 -z-10 h-28 w-28 rotate-12 rounded-[24px] border border-surface/50 bg-surface/20" />
    </>
  );

  if (!pace) {
    return (
      <section aria-label={t('fin_net')} className={shell}>
        {glass}
        <p className="text-sm font-medium">{t('fin_net')} {periodShort}</p>
        <p className="mt-3 font-display text-figure tabular-nums md:text-display">
          <AnimatedNumber value={net} format={(n) => formatSignedMoney(n, locale)} />
        </p>
        <p className="mt-2 max-w-sm text-sm">{t('fin_hero_net_hint')}</p>
        {budgetHref && (
          <Button size="sm" variant="primary" icon="plus" className="mt-4" href={budgetHref}>{t('fin_add_budget')}</Button>
        )}
      </section>
    );
  }

  const pct = pace.limit > 0 ? Math.round((pace.spent / pace.limit) * 100) : 0;
  const filled = Math.min(TICKS, Math.round((Math.min(pct, 100) / 100) * TICKS));
  // Where an even spend would be today: a taller tick.
  const marker = pace.current ? Math.min(TICKS - 1, Math.floor(pace.elapsed * TICKS)) : -1;
  const status = pace.current ? t(PACE_LABEL[pace.status]) : pace.status === 'over' ? t('fin_pace_over') : t('fin_pace_ended');

  return (
    <section aria-label={title ?? t('fin_budget_month_left')} className={shell}>
      {glass}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{title ?? t('fin_budget_month_left')} · {periodShort}</p>
        <span className={cn('rounded-full bg-surface px-2.5 py-0.5 text-caption font-medium', pace.status === 'over' ? 'text-danger' : 'text-fg')}>
          {status}
        </span>
      </div>
      <p className="mt-3 font-display text-figure tabular-nums md:text-display">
        <AnimatedNumber value={pace.left} format={money} />
      </p>
      <p className="mt-1 text-sm">{t(pace.left >= 0 ? 'fin_hero_left_of' : 'fin_hero_of', { limit: money(pace.limit) })}</p>

      <div className="mt-5 flex items-center gap-3">
        <div aria-hidden="true" className="flex h-6 flex-1 items-end justify-between">
          {Array.from({ length: TICKS }, (_, i) => (
            <span
              key={i}
              className={cn('w-[3px] rounded-full', i === marker ? 'h-full bg-accent-fg' : 'h-4/5', i !== marker && (i < filled ? 'bg-accent-fg' : 'bg-accent-fg/20'))}
            />
          ))}
        </div>
        <span className="rounded-full bg-surface px-2.5 py-0.5 text-caption font-medium tabular-nums text-fg">{pct}%</span>
      </div>

      <p className="mt-3 text-sm">
        {t('fin_hero_spent', { spent: money(pace.spent) })}
        {pace.current && (
          <>
            {' · '}
            {pace.perDay !== null
              ? <><span className="font-medium">{t('fin_per_day', { amount: money(pace.perDay) })}</span> · {t('fin_days_left', { days: pace.daysLeft })}</>
              : t('fin_hero_no_left', { days: pace.daysLeft })}
          </>
        )}
      </p>
    </section>
  );
}
