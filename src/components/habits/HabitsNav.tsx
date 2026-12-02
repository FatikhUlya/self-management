'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';

/** Tabs of the Habit module: Today · Calendar · Stats. */
export function HabitsNav() {
  const t = useT();
  return (
    <SubNav
      label={t('mod_habits')}
      items={[
        { href: '/habits', label: t('hab_tab_today') },
        { href: '/habits/calendar', label: t('hab_tab_calendar') },
        { href: '/habits/stats', label: t('hab_tab_stats') },
      ]}
    />
  );
}
