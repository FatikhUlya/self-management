'use client';

// The signed-in account's row: display name and the theme and language
// chosen on any device. This device keeps a copy in localStorage so the
// first paint is right; the account value wins when it differs.
import { useEffect } from 'react';
import { createTableStore, useTable, type Item } from '../store';
import { getDataSession } from '../session';
import { useI18n } from '@/lib/i18n/context';
import { useTheme, type ThemePreference } from '@/lib/hooks/useTheme';

export type Account = Item<'users'>;
export const accountStore = createTableStore('users');

const isTheme = (v: unknown): v is ThemePreference => v === 'light' || v === 'dark' || v === 'system';

/** Saves a preference to the account (signed in only). Failures are left to the next change. */
export async function savePreferences(patch: Partial<Pick<Account, 'theme' | 'locale' | 'display_name'>>) {
  if (getDataSession()?.mode !== 'remote') return;
  await accountStore.load();
  const row = accountStore.getSnapshot().items[0];
  if (row) await accountStore.update(row.id, patch);
}

/** Applies the account's theme and language on this device once they load. */
export function usePreferenceSync(enabled: boolean) {
  const account = useTable(accountStore);
  const { locale, setLocale } = useI18n();
  const { preference, setPreference } = useTheme();
  const row = enabled ? account.items[0] : undefined;

  useEffect(() => {
    if (!row) return;
    if (isTheme(row.theme) && row.theme !== preference) setPreference(row.theme);
    if (row.locale === 'id' || row.locale === 'en') {
      if (row.locale !== locale) setLocale(row.locale);
    } else {
      // Older accounts have no language yet: keep this device's choice.
      void savePreferences({ locale }).catch(() => undefined);
    }
    // Only when the stored row changes, not on every local change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.theme, row?.locale]);
}
