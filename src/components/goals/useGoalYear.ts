'use client';

// The year the Goals module is planning for, shared by Rencana tahunan,
// Pustaka and a goal's page, and remembered on this device so next year can
// be planned ahead.
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { todayISO } from '@/lib/date';

const RANGE = 5;

export function useGoalYear() {
  const today = todayISO();
  const current = Number(today.slice(0, 4));
  const allowed = Array.from({ length: RANGE * 2 + 1 }, (_, i) => current - RANGE + i);
  const [year, setYear] = usePersistentState<number>('goals:year', current, allowed);
  return {
    year,
    setYear,
    current,
    today,
    /** A date inside the chosen year: today in the current year, else 1 January. */
    anchor: year === current ? today : `${year}-01-01`,
  };
}
