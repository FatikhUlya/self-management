'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';

/** Tabs of the Health module. */
export function HealthNav() {
  const t = useT();
  return (
    <SubNav
      label={t('mod_health')}
      items={[
        { href: '/health', label: t('hl_tab_today') },
        { href: '/health/nutrition', label: t('hl_tab_nutrition') },
        { href: '/health/workout', label: t('hl_tab_workout') },
        { href: '/health/body', label: t('hl_tab_body') },
      ]}
    />
  );
}
