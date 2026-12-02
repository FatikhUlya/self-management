'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { id as idTranslations, type TranslationKey } from './id';
import { en as enTranslations } from './en';

export type Locale = 'id' | 'en';
export type { TranslationKey };

export const LOCALE_KEY = 'lifeos-locale';

const translations: Record<Locale, Record<TranslationKey, string>> = {
  id: idTranslations,
  en: enTranslations,
};

type Vars = Record<string, string | number>;

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** Text for a key; `{name}` placeholders are filled from vars. */
  t: (key: TranslationKey, vars?: Vars) => string;
}

function translate(locale: Locale, key: TranslationKey, vars?: Vars): string {
  const text = translations[locale][key] ?? translations.id[key] ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'id',
  setLocale: () => {},
  t: (key, vars) => translate('id', key, vars),
});

export function I18nProvider({ children }: { children: ReactNode }) {
  // Starts as 'id' on server and client (no hydration mismatch), then reads the saved choice.
  const [locale, setLocaleState] = useState<Locale>('id');

  useEffect(() => {
    const saved = window.localStorage.getItem(LOCALE_KEY);
    if (saved === 'en' || saved === 'id') setLocaleState(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    window.localStorage.setItem(LOCALE_KEY, next);
  }, []);

  const t = useCallback((key: TranslationKey, vars?: Vars) => translate(locale, key, vars), [locale]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

export function useT() {
  return useContext(I18nContext).t;
}
