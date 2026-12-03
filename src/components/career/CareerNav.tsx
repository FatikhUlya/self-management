'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';

/** Tabs of the Career module. */
export function CareerNav() {
  const t = useT();
  return (
    <SubNav
      label={t('mod_career')}
      items={[
        { href: '/work', label: t('cr_tab_applications') },
        { href: '/work/roadmap', label: t('cr_tab_roadmap') },
        { href: '/work/notes', label: t('cr_tab_notes') },
      ]}
    />
  );
}
