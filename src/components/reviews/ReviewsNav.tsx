'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';

/** Tabs of the Evaluation module: This period · Lessons · History. */
export function ReviewsNav() {
  const t = useT();
  return (
    <SubNav
      label={t('mod_reviews')}
      items={[
        { href: '/reviews', label: t('rv_tab_period') },
        { href: '/reviews/lessons', label: t('rv_tab_lessons') },
        { href: '/reviews/history', label: t('rv_tab_history') },
      ]}
    />
  );
}
