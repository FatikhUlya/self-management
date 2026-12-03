'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';

/** Tabs of the Learning module. */
export function LearningNav() {
  const t = useT();
  return (
    <SubNav
      label={t('mod_learning')}
      items={[
        { href: '/learning', label: t('ln_tab_overview') },
        { href: '/learning/paths', label: t('ln_tab_paths') },
        { href: '/learning/sessions', label: t('ln_tab_sessions') },
        { href: '/learning/reading', label: t('ln_tab_reading') },
        { href: '/learning/dictionary', label: t('ln_tab_dictionary') },
      ]}
    />
  );
}
