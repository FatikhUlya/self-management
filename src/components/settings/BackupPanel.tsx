'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Surface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import {
  type BackupFile,
  type RestoreSummary,
  LAST_BACKUP_KEY,
  backupFileName,
  countRows,
  createBackup,
  downloadBackup,
  parseBackup,
  rememberBackupTime,
  restoreBackup,
} from '@/lib/backup';

type Status = { tone: 'info' | 'error' | 'success'; text: string } | null;

function formatWhen(iso: string | null): string {
  if (!iso) return 'Belum pernah';
  const d = new Date(iso);
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Settings › Data: full backup download and restore (merge by id). */
export function BackupPanel() {
  const [busy, setBusy] = useState<'backup' | 'restore' | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [pending, setPending] = useState<{ name: string; file: BackupFile } | null>(null);
  const [summary, setSummary] = useState<RestoreSummary | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLastBackup(window.localStorage.getItem(LAST_BACKUP_KEY));
  }, []);

  const handleBackup = async () => {
    setBusy('backup');
    setStatus({ tone: 'info', text: 'Mengumpulkan data…' });
    try {
      const file = await createBackup();
      downloadBackup(file);
      rememberBackupTime();
      setLastBackup(new Date().toISOString());
      const failed = file.errors ? Object.keys(file.errors) : [];
      setStatus(
        failed.length
          ? { tone: 'error', text: `Cadangan diunduh, tetapi ${failed.length} tabel tidak bisa dibaca: ${failed.join(', ')}.` }
          : { tone: 'success', text: `Cadangan diunduh: ${countRows(file)} baris data, ${Object.keys(file.local).length} pengaturan lokal.` },
      );
    } catch (e) {
      setStatus({ tone: 'error', text: `Gagal membuat cadangan: ${e instanceof Error ? e.message : String(e)}` });
    } finally {
      setBusy(null);
    }
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    setSummary(null);
    try {
      const file = parseBackup(await picked.text());
      setPending({ name: picked.name, file });
      setStatus(null);
    } catch (e) {
      setPending(null);
      setStatus({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    }
  };

  const handleRestore = async () => {
    if (!pending) return;
    setBusy('restore');
    try {
      // Safety net: keep a copy of the current data before merging anything in.
      setStatus({ tone: 'info', text: 'Mengunduh cadangan data saat ini dulu…' });
      const current = await createBackup();
      downloadBackup(current, 'sebelum-pulihkan-' + backupFileName());

      setStatus({ tone: 'info', text: 'Memulihkan data…' });
      const result = await restoreBackup(pending.file);
      setSummary(result);
      setPending(null);
      const failed = Object.keys(result.failed);
      setStatus(
        failed.length
          ? { tone: 'error', text: `Sebagian gagal dipulihkan (${failed.join(', ')}). Detail di bawah.` }
          : { tone: 'success', text: 'Data dipulihkan. Muat ulang halaman untuk melihat hasilnya.' },
      );
    } catch (e) {
      setStatus({ tone: 'error', text: `Gagal memulihkan: ${e instanceof Error ? e.message : String(e)}` });
    } finally {
      setBusy(null);
    }
  };

  const toneClass =
    status?.tone === 'error'
      ? 'text-destructive'
      : status?.tone === 'success'
        ? 'text-foreground'
        : 'text-muted-foreground';

  return (
    <Surface className="p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">Cadangkan & pulihkan</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Cadangan berisi semua data Anda (semua tabel) dan pengaturan lokal di perangkat ini. Simpan filenya di tempat aman.
        </p>
        <p className="text-sm text-muted-foreground mt-1">Cadangan terakhir: {formatWhen(lastBackup)}</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <Button variant="primary" onClick={handleBackup} disabled={busy !== null}>
          {busy === 'backup' ? 'Mencadangkan…' : 'Cadangkan sekarang'}
        </Button>
        <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={busy !== null}>
          Pulihkan dari file
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Pilih file cadangan"
          onChange={handleFile}
        />
      </div>

      {pending && (
        <div className="rounded-lg border border-border p-4 space-y-3">
          <p className="text-sm text-foreground">
            <strong>{pending.name}</strong> · dibuat {formatWhen(pending.file.exportedAt)} · {countRows(pending.file)} baris
          </p>
          <ul className="text-sm text-muted-foreground grid grid-cols-2 sm:grid-cols-3 gap-x-4">
            {Object.entries(pending.file.tables)
              .filter(([, rows]) => rows.length > 0)
              .map(([table, rows]) => (
                <li key={table}>
                  {table}: {rows.length}
                </li>
              ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Data digabungkan: baris dengan id yang sama ditimpa dengan isi dari file, baris lain tidak disentuh, tidak ada yang dihapus.
            Cadangan data saat ini diunduh otomatis sebelum pemulihan.
          </p>
          <div className="flex gap-2">
            <Button variant="primary" onClick={handleRestore} disabled={busy !== null}>
              {busy === 'restore' ? 'Memulihkan…' : 'Pulihkan'}
            </Button>
            <Button variant="ghost" onClick={() => setPending(null)} disabled={busy !== null}>
              Batal
            </Button>
          </div>
        </div>
      )}

      {status && (
        <p role="status" className={`text-sm ${toneClass}`}>
          {status.text}
        </p>
      )}

      {summary && (
        <div className="text-sm text-muted-foreground space-y-1">
          <p>
            Dipulihkan: {Object.values(summary.restored).reduce((a, b) => a + b, 0)} baris, {summary.localKeys} pengaturan lokal.
          </p>
          {Object.entries(summary.failed).map(([table, message]) => (
            <p key={table} className="text-destructive">
              {table}: {message}
            </p>
          ))}
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
            Muat ulang
          </Button>
        </div>
      )}
    </Surface>
  );
}
