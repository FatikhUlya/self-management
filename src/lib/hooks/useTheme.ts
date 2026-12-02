'use client';

import { useCallback, useEffect, useState } from 'react';

import { THEME_KEY, type ThemePreference } from '@/lib/theme';

export type { ThemePreference };
const EVENT = 'lifeos-theme-change';

function readPreference(): ThemePreference {
  const saved = window.localStorage.getItem(THEME_KEY);
  return saved === 'dark' || saved === 'system' ? saved : 'light';
}

function resolve(pref: ThemePreference): 'light' | 'dark' {
  if (pref !== 'system') return pref;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(pref: ThemePreference) {
  document.documentElement.classList.toggle('dark', resolve(pref) === 'dark');
}

/**
 * Theme preference shared by every caller. Light is the default.
 * The class is first set before paint by the script in app/layout.tsx.
 */
export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>('light');
  const [resolved, setResolved] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const sync = () => {
      const pref = readPreference();
      setPreferenceState(pref);
      setResolved(resolve(pref));
      apply(pref);
    };
    sync();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    window.addEventListener(EVENT, sync);
    media.addEventListener('change', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      media.removeEventListener('change', sync);
    };
  }, []);

  const setPreference = useCallback((pref: ThemePreference) => {
    window.localStorage.setItem(THEME_KEY, pref);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const toggle = useCallback(() => {
    setPreference(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
  }, [setPreference]);

  return { preference, theme: resolved, setPreference, toggle };
}
