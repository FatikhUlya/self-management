'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';

/** Tabs of the Self module. */
export function SelfNav() {
  const t = useT();
  return (
    <SubNav
      label={t('mod_self')}
      items={[
        { href: '/self', label: t('sf_tab_profile') },
        { href: '/self/about', label: t('ab_title') },
        { href: '/self/assessments', label: t('sf_tab_assessments') },
        { href: '/self/feedback', label: t('sf_tab_feedback') },
        { href: '/self/principles', label: t('sf_tab_principles') },
        { href: '/self/decisions', label: t('sf_tab_decisions') },
      ]}
    />
  );
}
