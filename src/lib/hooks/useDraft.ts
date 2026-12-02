'use client';

// Keeps an unsaved long form in localStorage, per item, so a closed tab or a
// lost connection does not lose writing. The page shows "Draft restored · Discard".
import { useCallback, useEffect, useRef } from 'react';

const PREFIX = 'lifeos:draft:';

export function readDraft<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function clearDraft(key: string) {
  window.localStorage.removeItem(PREFIX + key);
}

/**
 * Saves `value` under `key` shortly after each change while `dirty`; removes
 * it when the form matches what is saved. Pass key null until the form has
 * been filled for that item.
 */
export function useDraft<T>(key: string | null, value: T, dirty: boolean) {
  const serialized = JSON.stringify(value);
  const latest = useRef({ key, serialized, dirty });
  latest.current = { key, serialized, dirty };

  useEffect(() => {
    if (!key) return;
    const id = window.setTimeout(() => {
      if (dirty) window.localStorage.setItem(PREFIX + key, serialized);
      else clearDraft(key);
    }, 400);
    return () => window.clearTimeout(id);
  }, [key, serialized, dirty]);

  // Leaving the page within the 400 ms still keeps the text.
  useEffect(() => {
    const flush = () => {
      const l = latest.current;
      if (l.key && l.dirty) window.localStorage.setItem(PREFIX + l.key, l.serialized);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  return useCallback(() => key && clearDraft(key), [key]);
}
