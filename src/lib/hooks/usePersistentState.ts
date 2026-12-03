'use client';

import { useCallback, useEffect, useState } from 'react';

const PREFIX = 'lifeos:ui:';

/**
 * UI state remembered on this device (last tab, filter, view). Not for data.
 * Starts at `initial` on the server and first render, then reads the saved value.
 */
export function usePersistentState<T extends string | number | boolean>(key: string, initial: T, allowed?: readonly T[]) {
  const [value, setValue] = useState<T>(initial);

  useEffect(() => {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return;
    try {
      const saved = JSON.parse(raw) as T;
      if (typeof saved === typeof initial && (!allowed || allowed.includes(saved))) setValue(saved);
    } catch {
      /* ignore a broken value */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      window.localStorage.setItem(PREFIX + key, JSON.stringify(next));
    },
    [key],
  );

  return [value, update] as const;
}
