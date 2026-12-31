'use client';

// One line on Beranda when this device has no backup from the last 30 days.
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useBackup } from '@/components/settings/useBackup';
import { useT } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { addDays, todayISO } from '@/lib/date';
import { LAST_BACKUP_KEY, backupAge, backupDue } from '@/lib/backup';

export function BackupReminder() {
  const t = useT();
  const toast = useToast();
  const { run, busy } = useBackup();
  const today = todayISO();
  // Undefined until mounted: the server does not know this device's last backup.
  const [last, setLast] = useState<string | null | undefined>(undefined);
  const [snoozed, setSnoozed] = usePersistentState<string>('backup:snooze', '');
  useEffect(() => setLast(window.localStorage.getItem(LAST_BACKUP_KEY)), []);

  if (last === undefined || snoozed > today || !backupDue(last, today)) return null;

  const backup = async () => {
    const { saved, problem } = await run();
    if (saved) setLast(new Date().toISOString());
    else if (problem) toast.error(problem);
  };

  return (
    <section aria-label={t('st_backup')} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border/70 bg-surface py-2 pl-4 pr-2 text-sm text-fg">
      <Icon name="download" size={16} className="text-fg-muted" />
      <span className="min-w-0 flex-1 basis-40">{last ? t('home_backup_old', { days: backupAge(last, today) ?? 0 }) : t('home_backup_never')}</span>
      <span className="ml-auto flex gap-1">
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setSnoozed(addDays(today, 7))}>{t('home_backup_later')}</Button>
        <Button size="sm" variant="secondary" loading={busy} onClick={() => void backup()}>{t('home_backup_now')}</Button>
      </span>
    </section>
  );
}
