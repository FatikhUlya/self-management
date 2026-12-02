'use client';

import { useT } from '@/lib/i18n/context';
import { Button } from './Button';
import { Icon } from './Icon';

/** Shown when data could not be loaded. Always offers a retry. */
export function ErrorState({ title, description, onRetry }: { title?: string; description?: string; onRetry: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="flex flex-col items-center justify-center rounded-lg border border-danger/30 bg-danger-soft px-6 py-10 text-center">
      <Icon name="alertCircle" size={24} className="mb-3 text-danger" />
      <p className="text-title-sm text-fg">{title ?? t('ui_load_failed')}</p>
      <p className="mt-1 max-w-sm text-sm text-fg-muted">{description ?? t('ui_load_failed_hint')}</p>
      <Button className="mt-4" icon="refresh" onClick={onRetry}>
        {t('ui_retry')}
      </Button>
    </div>
  );
}
