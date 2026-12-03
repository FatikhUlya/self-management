'use client';

// Top row of Beranda: one lime hero card with today's progress, then two
// small stat cards that open their module.
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

const TICKS = 36;
const pad2 = (n: number) => String(n).padStart(2, '0');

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
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <section
        aria-label={t('home_done')}
        className="relative isolate overflow-hidden rounded-xl bg-gradient-to-br from-accent to-accent-light p-5 text-accent-fg shadow-sm col-span-2 md:p-6"
      >
        {/* Glassy tiles, decoration only. */}
        <span aria-hidden="true" className="absolute -right-8 -top-10 -z-10 h-44 w-44 rotate-12 rounded-[32px] border border-surface/50 bg-surface/25" />
        <span aria-hidden="true" className="absolute right-12 top-6 -z-10 h-28 w-28 rotate-12 rounded-[24px] border border-surface/50 bg-surface/20" />

        <p className="text-sm font-medium">{t('home_done')}</p>
        <p className="mt-3 flex items-baseline gap-2 font-display">
          <AnimatedNumber value={done} format={pad2} className="text-hero tabular-nums" />
          <span className="text-title font-light">/ {pad2(total)}</span>
        </p>
        <p className="mt-1 text-sm">{t('home_done_detail', { tasks: tasksDone, habits: habitsDone, total: habitsTotal })}</p>

        <div className="mt-5 flex items-center gap-3">
          <div aria-hidden="true" className="flex h-6 flex-1 items-end justify-between">
            {Array.from({ length: TICKS }, (_, i) => (
              <span key={i} className={cn('h-full w-[3px] rounded-full', i < filled ? 'bg-accent-fg' : 'bg-accent-fg/20')} />
            ))}
          </div>
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-caption font-medium tabular-nums text-fg">{pct}%</span>
        </div>
      </section>

      <StatTile href="/tasks" icon="checkSquare" label={t('mod_tasks')} done={tasksDone} total={tasksTotal} />
      <StatTile href="/habits" icon="repeat" label={t('mod_habits')} done={habitsDone} total={habitsTotal} tinted />
    </div>
  );
}

function StatTile({ href, icon, label, done, total, tinted }: {
  href: string;
  icon: string;
  label: string;
  done: number;
  total: number;
  tinted?: boolean;
}) {
  const segments = Math.min(total, 8);
  const lit = total ? Math.round((done / total) * segments) : 0;
  return (
    <Card href={href} className={cn('flex flex-col', tinted && 'bg-gradient-to-br from-primary-soft to-surface')}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-fg">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2">
            <Icon name={icon} size={16} />
          </span>
          <span className="truncate">{label}</span>
        </span>
        <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-fg">
          <Icon name="arrowUpRight" size={16} />
        </span>
      </div>
      <p className="mt-auto flex items-baseline gap-1.5 pt-6 font-display">
        <span className="text-figure tabular-nums text-fg">{pad2(done)}</span>
        <span className="text-base font-light text-fg-muted">/ {pad2(total)}</span>
      </p>
      {segments > 0 && (
        <div aria-hidden="true" className="mt-3 flex gap-1">
          {Array.from({ length: segments }, (_, i) => (
            <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < lit ? 'bg-primary' : 'bg-surface-2')} />
          ))}
        </div>
      )}
    </Card>
  );
}
