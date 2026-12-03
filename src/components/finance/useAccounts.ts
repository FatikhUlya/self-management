'use client';

import { useMemo } from 'react';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { accountsStore, compareAccounts, isArchivedAccount, type Account } from '@/lib/data/tables/money';
import type { SelectOption } from '@/components/ui/Select';

/** Accounts in their order, and select options (an archived account shows only when it is the one chosen). */
export function useAccounts() {
  const t = useT();
  const state = useTable(accountsStore);
  const all = useMemo(() => [...state.items].sort(compareAccounts), [state.items]);
  const active = useMemo(() => all.filter((a) => !isArchivedAccount(a)), [all]);
  const options = (selected?: string | null, empty?: string): SelectOption[] => {
    const list: Account[] = [...active];
    const chosen = selected ? all.find((a) => a.id === selected) : undefined;
    if (chosen && isArchivedAccount(chosen)) list.push(chosen);
    return [
      ...(empty ? [{ value: '', label: empty }] : []),
      ...list.map((a) => ({ value: a.id, label: isArchivedAccount(a) ? t('fin_archived_name', { name: a.name }) : a.name })),
    ];
  };
  return { state, all, active, options };
}
