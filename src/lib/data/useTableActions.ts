'use client';

// Store writes with the standard feedback: a failed save shows
// "Tidak bisa menyimpan · Coba lagi"; a delete hides the item at once and offers
// Undo for 6 seconds before it is really deleted.
import { useMemo } from 'react';
import type { TableName } from '@/lib/supabase/types';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import type { Item, NewItem, Patch, TableStore } from './store';

export interface TableActions<N extends TableName> {
  /** Resolves to the saved item, or null when saving failed (the toast offers a retry). */
  add(input: NewItem<N>): Promise<Item<N> | null>;
  /** Resolves to false when saving failed (the change is rolled back). */
  update(id: string, patch: Patch<N>): Promise<boolean>;
  /** Deletes with Undo. `message` is the toast text, e.g. “"Bayar listrik" dihapus”. */
  remove(id: string, message?: string): void;
}

export function useTableActions<N extends TableName>(store: TableStore<N>): TableActions<N> {
  const toast = useToast();
  const t = useT();

  return useMemo(() => {
    const actions: TableActions<N> = {
      async add(input) {
        try {
          return await store.add(input);
        } catch {
          toast.error(t('ui_save_failed'), () => void actions.add(input));
          return null;
        }
      },
      async update(id, patch) {
        try {
          await store.update(id, patch);
          return true;
        } catch {
          toast.error(t('ui_save_failed'), () => void actions.update(id, patch));
          return false;
        }
      },
      remove(id, message) {
        const pending = store.removeLater(id);
        toast.undoable(message ?? t('ui_deleted'), {
          onUndo: pending.undo,
          onCommit: () =>
            pending.commit().catch(() => {
              toast.error(t('ui_delete_failed'), () => actions.remove(id, message));
            }),
        });
      },
    };
    return actions;
  }, [store, toast, t]);
}
