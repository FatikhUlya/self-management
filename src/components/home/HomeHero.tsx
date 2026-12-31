'use client';

// The lime card on Beranda: today's tasks and habits in one short strip.
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

const TICKS = 24;

export interface HomeHeroProps {
  tasksDone: number;
  tasksTotal: number;
  habitsDone: number;
  habitsTotal: number;
}

export function HomeHero({ tasksDone, tasksTotal, habitsDone, habitsTotal }: HomeHeroProps) {
  const t = useT();
  const done = tasksDone + habitsDone;
  const total = tasksTotal + habitsTotal;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const filled = Math.round((pct / 100) * TICKS);

  return (
    <section
      aria-label={t('home_done')}
      className="relative isolate flex items-center gap-4 overflow-hidden rounded-xl bg-gradient-to-br from-accent to-accent-light px-5 py-4 text-accent-fg shadow-sm"
    >
      {/* Glassy tile, decoration only. */}
      <span aria-hidden="true" className="absolute -right-6 -top-10 -z-10 h-32 w-32 rotate-12 rounded-[32px] border border-surface/50 bg-surface/25" />

      <p className="flex shrink-0 items-baseline gap-1.5 font-display">
        <AnimatedNumber value={done} className="text-figure tabular-nums" />
        <span className="text-base font-light tabular-nums">/ {total}</span>
      </p>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{t('home_done')}</p>
        <p className="text-sm">{t('home_done_detail', { tasks: tasksDone, habits: habitsDone, total: habitsTotal })}</p>
      </div>
      <div aria-hidden="true" className="hidden h-6 w-40 items-end justify-between sm:flex">
        {Array.from({ length: TICKS }, (_, i) => (
          <span key={i} className={cn('h-full w-[3px] rounded-full', i < filled ? 'bg-accent-fg' : 'bg-accent-fg/20')} />
        ))}
      </div>
      <span className="shrink-0 rounded-full bg-surface px-2.5 py-0.5 text-caption font-medium tabular-nums text-fg">{pct}%</span>
    </section>
  );
}
