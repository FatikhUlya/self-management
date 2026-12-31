'use client';

import { useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { ignoreEvents, restoreEvents, type FinanceEvent } from '@/lib/data/tables/automation';

/** Ignores events with Undo. Resolves to true when all of them were saved. */
export function useIgnoreEvents() {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const undo = async (events: FinanceEvent[]) => {
    const failed = await restoreEvents(events);
    if (failed.length) toast.error(t('ui_save_failed'), () => void undo(failed));
  };

  const ignore = async (events: FinanceEvent[]): Promise<boolean> => {
    if (events.length === 0) return true;
    setBusy(true);
    const failed = await ignoreEvents(events);
    setBusy(false);
    const done = events.filter((e) => !failed.includes(e));
    if (done.length) toast.undoable(t('auto_ignored_n', { count: done.length }), { onUndo: () => void undo(done), onCommit: () => undefined });
    if (failed.length) toast.error(t('auto_ignore_failed', { count: failed.length }), () => void ignore(failed));
    return failed.length === 0;
  };

  return { ignore, busy };
}
