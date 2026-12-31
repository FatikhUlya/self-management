'use client';

import { useTable } from '@/lib/data/store';
import { principlesStore, principleLogsStore, principlesOn } from '@/lib/data/tables/principles';

/** The principles the journal asks about on a day, and how many were kept. */
export function useDayPrinciples(date: string) {
  const principles = useTable(principlesStore).items;
  const logs = useTable(principleLogsStore).items;
  const shown = principlesOn(principles, logs, date);
  const ofDay = logs.filter((l) => l.date === date && shown.some((p) => p.id === l.rule_id));
  return { total: shown.length, kept: ofDay.filter((l) => l.status === 'followed').length, answered: ofDay.length > 0 };
}
