'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

/** Reports ?date= of the address, also when it changes while the page is open. Needs a Suspense around it. */
export function DateFromLink({ onDate }: { onDate: (date: string) => void }) {
  const date = useSearchParams()?.get('date');
  useEffect(() => {
    if (date) onDate(date);
  }, [date, onDate]);
  return null;
}
