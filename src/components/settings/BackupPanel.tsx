'use client';

// Settings › Data: full backup download, restore (merge by id), and the
// copies of old browser data made before they were moved.
import { useEffect, useRef, useState } from 'react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { List, ListItem } from '@/components/ui/ListItem';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/lib/i18n/context';
import type { TranslationKey } from '@/lib/i18n/id';
import { diffDays, formatTimestamp, todayISO, toISODate } from '@/lib/date';
import { LOCAL_BACKUP_PREFIX } from '@/lib/data/localMigration';
import {
  type BackupFile, type RestoreSummary,
  LAST_BACKUP_KEY, backupFileName, countRows, createBackup, downloadBackup, parseBackup, rememberBackupTime, restoreBackup,
} from '@/lib/backup';

/** A backup older than this gets a reminder. */
const REMIND_DAYS = 30;

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BackupPanel() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState<'backup' | 'restore' | null>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [pending, setPending] = useState<{ name: string; file: BackupFile } | null>(null);
  const [summary, setSummary] = useState<RestoreSummary | null>(null);
  const [error, setError] = useState('');
  const [deviceCopies, setDeviceCopies] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLastBackup(window.localStorage.getItem(LAST_BACKUP_KEY));
    setDeviceCopies(Object.keys(window.localStorage).filter((k) => k.startsWith(LOCAL_BACKUP_PREFIX)).sort().reverse());
  }, []);

  const age = lastBackup ? diffDays(toISODate(new Date(lastBackup)), todayISO()) : null;

  const backup = async () => {
    setBusy('backup');
    setError('');
    try {
      const file = await createBackup();
      downloadBackup(file);
      rememberBackupTime();
      setLastBackup(new Date().toISOString());
      const failed = file.errors ? Object.keys(file.errors) : [];
      if (failed.length) setError(t('st_backup_partial', { tables: failed.join(', ') }));
      else toast.success(t('st_backup_done', { rows: countRows(file), keys: Object.keys(file.local).length }));
    } catch (e) {
      setError(t('st_backup_failed', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(null);
    }
  };

  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    setSummary(null);
    setError('');
    try {
      setPending({ name: picked.name, file: parseBackup(await picked.text()) });
    } catch (e) {
      setPending(null);
      const [code, table] = (e instanceof Error ? e.message : '').split(':');
      const known = code.startsWith('backup_err_') ? (code as TranslationKey) : 'backup_err_json';
      setError(t(known, { table: table ?? '' }));
    }
  };

  const restore = async () => {
    if (!pending) return;
    setBusy('restore');
    setError('');
    try {
      // Safety net: a copy of the current data is downloaded before anything is merged in.
      downloadBackup(await createBackup(), 'sebelum-pulihkan-' + backupFileName());
      const result = await restoreBackup(pending.file);
      setSummary(result);
      setPending(null);
      const failed = Object.keys(result.failed);
      if (failed.length) setError(t('st_restore_partial', { tables: failed.join(', ') }));
      else toast.success(t('st_restore_done'));
    } catch (e) {
      setError(t('st_restore_failed', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="space-y-4">
      <CardHeader title={t('st_backup')} />
      <p className="text-sm text-fg-muted">{t('st_backup_desc')}</p>
      <p className="text-sm text-fg-muted">{t('st_backup_excluded')}</p>
      <p className={age !== null && age < REMIND_DAYS ? 'text-sm text-fg-muted' : 'text-sm text-warning'}>
        {lastBackup
          ? t('st_backup_last', { when: formatTimestamp(lastBackup, locale), days: age ?? 0 })
          : t('st_backup_never')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon="download" onClick={backup} loading={busy === 'backup'} disabled={busy !== null}>{t('st_backup_now')}</Button>
        <Button icon="upload" onClick={() => inputRef.current?.click()} disabled={busy !== null}>{t('st_restore_from_file')}</Button>
        <input ref={inputRef} type="file" accept="application/json,.json" className="sr-only" aria-label={t('st_pick_backup')} tabIndex={-1} onChange={pick} />
      </div>

      {pending && (
        <div className="space-y-3 rounded-md border border-border p-4">
          <p className="text-sm text-fg">
            <strong className="font-medium">{pending.name}</strong>
            {' · '}
            {t('st_backup_made', { when: formatTimestamp(pending.file.exportedAt, locale), rows: countRows(pending.file) })}
          </p>
          <ul className="grid grid-cols-2 gap-x-4 text-sm text-fg-muted sm:grid-cols-3">
            {Object.entries(pending.file.tables)
              .filter(([, rows]) => rows.length > 0)
              .map(([table, rows]) => <li key={table} className="truncate">{table}: {rows.length}</li>)}
          </ul>
          <p className="text-sm text-fg-muted">{t('st_restore_explain')}</p>
          <div className="flex gap-2">
            <Button variant="primary" onClick={restore} loading={busy === 'restore'} disabled={busy !== null}>{t('st_restore')}</Button>
            <Button variant="ghost" onClick={() => setPending(null)} disabled={busy !== null}>{t('ui_cancel')}</Button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {summary && (
        <div className="space-y-2 text-sm text-fg-muted">
          <p>{t('st_restored', { rows: Object.values(summary.restored).reduce((a, b) => a + b, 0), keys: summary.localKeys })}</p>
          {summary.skipped.length > 0 && <p>{t('st_restore_skipped')}</p>}
          {Object.entries(summary.failed).map(([table, message]) => (
            <p key={table} className="text-danger">{table}: {message}</p>
          ))}
          <Button size="sm" icon="refresh" onClick={() => window.location.reload()}>{t('st_reload')}</Button>
        </div>
      )}

      {deviceCopies.length > 0 && (
        <div className="space-y-2 border-t border-border pt-4">
          <h3 className="text-title-sm text-fg">{t('st_device_copies')}</h3>
          <p className="text-sm text-fg-muted">{t('st_device_copies_desc')}</p>
          <List label={t('st_device_copies')}>
            {deviceCopies.map((key) => {
              const when = key.slice(LOCAL_BACKUP_PREFIX.length);
              const label = Number.isNaN(Date.parse(when)) ? when : formatTimestamp(when, locale);
              return (
                <ListItem
                  key={key}
                  title={label}
                  trailing={
                    <Button
                      size="sm"
                      icon="download"
                      aria-label={t('st_download_copy', { when: label })}
                      onClick={() => download(`lifeos-data-lama-${when.replace(/[:.]/g, '-')}.json`, window.localStorage.getItem(key) ?? '{}', 'application/json')}
                    >
                      {t('st_download')}
                    </Button>
                  }
                />
              );
            })}
          </List>
        </div>
      )}
    </Card>
  );
}

export { download };
