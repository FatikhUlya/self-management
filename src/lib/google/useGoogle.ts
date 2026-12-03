'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { getGoogleStatus, listGoogleEvents, subscribeGoogleStatus, type GoogleEvent, type GoogleStatus } from './calendar';
import { pendingGoogleCount, subscribePending } from './sync';

export function useGoogleStatus(): GoogleStatus {
  return useSyncExternalStore(subscribeGoogleStatus, getGoogleStatus, () => 'disconnected' as GoogleStatus);
}

/** Changes waiting to be sent to Google on this device. */
export function usePendingGoogle(): number {
  return useSyncExternalStore(subscribePending, pendingGoogleCount, () => 0);
}

/** Google events between two days, read live while connected. */
export function useGoogleEvents(from: string, to: string) {
  const status = useGoogleStatus();
  const [state, setState] = useState<{ events: GoogleEvent[]; error: boolean; loading: boolean }>({ events: [], error: false, loading: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (status !== 'connected') {
      setState({ events: [], error: false, loading: false });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: false }));
    listGoogleEvents(from, to)
      .then((events) => alive && setState({ events, error: false, loading: false }))
      // Keep what was shown; just say it could not be refreshed.
      .catch(() => alive && setState((s) => ({ ...s, error: true, loading: false })));
    return () => {
      alive = false;
    };
  }, [status, from, to, attempt]);

  return { ...state, status, retry: () => setAttempt((n) => n + 1) };
}
