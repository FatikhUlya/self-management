'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';

/** Tabs of the Journal module: Entry · Archive. */
export function JournalNav() {
  const t = useT();
  return (
    <SubNav
      label={t('mod_journal')}
      items={[
        { href: '/journal', label: t('jr_tab_entry') },
        { href: '/journal/archive', label: t('jr_tab_archive') },
      ]}
    />
  );
}
