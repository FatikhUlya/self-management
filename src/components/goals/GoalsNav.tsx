'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { lifeGoalsStore } from '@/lib/data/tables/lifeGoals';

/** Tabs of the Goals module: This year · Library · Compass (+ Review while goals need it). */
export function GoalsNav() {
  const t = useT();
  const review = useTable(lifeGoalsStore).items.filter((g) => g.needs_review).length;
  return (
    <SubNav
      label={t('mod_goals')}
      items={[
        { href: '/goals', label: t('goal_tab_year') },
        { href: '/goals/library', label: t('goal_tab_library') },
        { href: '/goals/compass', label: t('goal_tab_compass') },
        ...(review ? [{ href: '/goals/review', label: t('goal_tab_review'), count: review }] : []),
      ]}
    />
  );
}
