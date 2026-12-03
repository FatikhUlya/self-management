'use client';

import * as React from 'react';
import { useT } from '@/lib/i18n/context';
import { Button } from './Button';
import { Sheet } from './Sheet';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: React.ReactNode;
  /** Say exactly what will be removed, e.g. "The habit and its 214 check-ins." */
  description?: React.ReactNode;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
}

/**
 * Only for actions that remove more than the item itself (a habit with its
 * history, a project with its tasks). Plain deletes use the undo toast instead.
 */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel, tone = 'danger' }: ConfirmDialogProps) {
  const t = useT();
  const [busy, setBusy] = React.useState(false);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            {t('ui_cancel')}
          </Button>
          <Button
            type="button"
            variant={tone === 'danger' ? 'danger' : 'primary'}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel ?? t('ui_delete')}
          </Button>
        </>
      }
    >
      {description && <p className="text-base text-fg-muted">{description}</p>}
    </Sheet>
  );
}
