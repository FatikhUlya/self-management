'use client';

// One tap backup, used by Pengaturan and the reminder on Beranda.
import { useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { countRows, createBackup, downloadBackup, rememberBackupTime } from '@/lib/backup';

export function useBackup() {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  /** Downloads a backup. Resolves to a message when it failed or is not complete, else null. */
  const run = async (): Promise<{ saved: boolean; problem: string | null }> => {
    setBusy(true);
    try {
      const file = await createBackup();
      downloadBackup(file);
      const failed = file.errors ? Object.keys(file.errors) : [];
      if (failed.length) return { saved: false, problem: t('st_backup_partial', { tables: failed.join(', ') }) };
      rememberBackupTime();
      toast.success(t('st_backup_done', { rows: countRows(file), keys: Object.keys(file.local).length }));
      return { saved: true, problem: null };
    } catch (e) {
      return { saved: false, problem: t('st_backup_failed', { message: e instanceof Error ? e.message : String(e) }) };
    } finally {
      setBusy(false);
    }
  };

  return { run, busy };
}
