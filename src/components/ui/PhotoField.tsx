'use client';

// Pick a photo (camera on phones), shown small; stored as a small JPEG.
import { useRef, useState } from 'react';
import { Button } from './Button';
import { useToast } from './Toast';
import { useT } from '@/lib/i18n/context';
import { compressPhoto } from '@/lib/photo';

export function PhotoField({ label, value, onChange, onBusy }: { label: string; value: string; onChange: (dataUrl: string) => void; onBusy?: (busy: boolean) => void }) {
  const t = useT();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const busyTo = (b: boolean) => {
    setBusy(b);
    onBusy?.(b);
  };
  return (
    <div className="space-y-2">
      <span className="block text-sm font-medium text-fg">{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        {value && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt={label} className="h-20 w-20 rounded-lg border border-border object-cover" />
        )}
        <Button type="button" variant="secondary" icon="camera" loading={busy} onClick={() => file.current?.click()}>
          {value ? t('hl_photo_replace') : t('hl_photo_pick')}
        </Button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={async (e) => {
            const picked = e.target.files?.[0];
            e.target.value = '';
            if (!picked) return;
            busyTo(true);
            try {
              onChange(await compressPhoto(picked));
            } catch {
              toast.error(t('hl_photo_failed'));
            } finally {
              busyTo(false);
            }
          }}
        />
        {value && <Button type="button" variant="ghost" icon="trash" onClick={() => onChange('')}>{t('hl_photo_remove')}</Button>}
      </div>
    </div>
  );
}
