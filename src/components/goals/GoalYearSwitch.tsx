'use client';

// ‹ year › for the Goals tabs, with a shortcut to next year from October.
import { Button } from '@/components/ui/Button';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { useT } from '@/lib/i18n/context';
import type { useGoalYear } from './useGoalYear';

export function GoalYearSwitch({ year, setYear, current, today, shortcut = true }: ReturnType<typeof useGoalYear> & { shortcut?: boolean }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PeriodNavigator type="year" types={['year']} anchor={`${year}-06-01`} onChange={(_, a) => setYear(Number(a.slice(0, 4)))} />
      {shortcut && year === current && Number(today.slice(5, 7)) >= 10 && (
        <Button variant="secondary" size="sm" icon="arrowRight" onClick={() => setYear(current + 1)}>
          {t('goal_plan_next_year', { year: current + 1 })}
        </Button>
      )}
    </div>
  );
}
