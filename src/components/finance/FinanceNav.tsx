'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';

/** Tabs of the Money module. */
export function FinanceNav() {
  const t = useT();
  return (
    <SubNav
      label={t('mod_finance')}
      items={[
        { href: '/finance', label: t('fin_tab_overview') },
        { href: '/finance/transactions', label: t('fin_tab_transactions') },
        { href: '/finance/budget', label: t('fin_tab_budget') },
        { href: '/finance/recurring', label: t('fin_tab_recurring') },
        { href: '/finance/accounts', label: t('fin_tab_accounts') },
        { href: '/finance/automation', label: t('fin_tab_automation') },
        { href: '/finance/savings', label: t('fin_tab_savings') },
        { href: '/finance/wishlist', label: t('fin_tab_wishlist') },
      ]}
    />
  );
}
