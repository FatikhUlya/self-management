'use client';

// Google Calendar connection: status, Connect / Reconnect / Disconnect.
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { connectGoogle, disconnectGoogle, GoogleConnectError } from '@/lib/google/calendar';
import { useGoogleStatus, usePendingGoogle } from '@/lib/google/useGoogle';
import { cn } from '@/lib/utils';

export function useConnectGoogle() {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const connect = async () => {
    setBusy(true);
    try {
      await connectGoogle();
      toast.success(t('gcal_connected_toast'));
    } catch (e) {
      const problem = e instanceof GoogleConnectError ? e.problem : 'other';
      toast.error(t(problem === 'again' ? 'gcal_connect_again' : problem === 'scope' ? 'gcal_scope_missing' : 'gcal_connect_failed'));
    } finally {
      setBusy(false);
    }
  };
  return { connect, busy };
}

/** Status and the one button that fits it. For Settings and the Calendar. */
export function GoogleConnectCard({ className }: { className?: string }) {
  const t = useT();
  const status = useGoogleStatus();
  const pending = usePendingGoogle();
  const { connect, busy } = useConnectGoogle();

  const badge =
    status === 'connected' ? <Badge tone="success">{t('gcal_status_connected')}</Badge>
    : status === 'expired' ? <Badge tone="warning">{t('gcal_status_expired')}</Badge>
    : status === 'unconfigured' ? <Badge>{t('gcal_status_unconfigured')}</Badge>
    : <Badge>{t('gcal_status_disconnected')}</Badge>;

  return (
    <div className={cn('flex flex-wrap items-start gap-3', className)}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-text">
        <Icon name="calendar" size={20} />
      </span>
      <div className="min-w-[12rem] flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-base font-medium text-fg">Google Calendar</p>
          {badge}
        </div>
        <p className="mt-1 text-sm text-fg-muted">
          {status === 'unconfigured' ? t('gcal_unconfigured_hint') : t('gcal_hint')}
        </p>
        {pending > 0 && <p className="mt-1 text-sm text-warning">{t('gcal_pending', { count: pending })}</p>}
      </div>
      {status === 'connected' ? (
        <Button variant="secondary" onClick={disconnectGoogle}>
          {t('gcal_disconnect')}
        </Button>
      ) : status !== 'unconfigured' ? (
        <Button variant="primary" loading={busy} onClick={connect}>
          {status === 'expired' ? t('gcal_reconnect') : t('gcal_connect')}
        </Button>
      ) : null}
    </div>
  );
}
