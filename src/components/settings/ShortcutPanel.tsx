'use client';

// Settings › iPhone Shortcut: make or revoke the token that lets an Apple
// Shortcut (run by Back Tap) list today's habits and check one off.
import { useCallback, useEffect, useState } from 'react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/lib/i18n/context';
import type { TranslationKey } from '@/lib/i18n/id';
import { useAuth } from '@/lib/auth';
import { formatTimestamp } from '@/lib/date';
import { SHORTCUT_PATH, createShortcutToken, getShortcutStatus, revokeShortcutToken, type ShortcutStatus } from '@/lib/data/shortcut';

const GUIDE: { title: TranslationKey; steps: TranslationKey[] }[] = [
  { title: 'st_sc_g1', steps: ['st_sc_a1', 'st_sc_a2'] },
  { title: 'st_sc_g2', steps: ['st_sc_b1', 'st_sc_b2', 'st_sc_b3', 'st_sc_b4', 'st_sc_b5', 'st_sc_b6', 'st_sc_b7', 'st_sc_b8', 'st_sc_b9', 'st_sc_b10'] },
  { title: 'st_sc_g3', steps: ['st_sc_c1', 'st_sc_c2', 'st_sc_c3'] },
  { title: 'st_sc_g4', steps: ['st_sc_d1', 'st_sc_d2', 'st_sc_d3'] },
];

export function ShortcutPanel() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const { isDbConnected } = useAuth();
  const [status, setStatus] = useState<ShortcutStatus | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<'renew' | 'revoke' | null>(null);
  const [listUrl, setListUrl] = useState(SHORTCUT_PATH);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setStatus(await getShortcutStatus());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // The phone's time zone rides along, so the server knows which day "today" is.
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    setListUrl(`${window.location.origin}${SHORTCUT_PATH}?tz=${encodeURIComponent(tz)}`);
    if (isDbConnected) void load();
  }, [isDbConnected, load]);

  const create = async () => {
    setBusy(true);
    try {
      setToken(await createShortcutToken());
      await load();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    try {
      await revokeShortcutToken();
      setToken('');
      await load();
      toast.success(t('st_sc_revoked'));
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t('st_sc_copied'));
    } catch {
      toast.error(t('st_diagnostics_failed'));
    }
  };

  const active = Boolean(status);
  const checkUrl = `${listUrl}&id=`;
  const copyField = (label: string, value: string, button: string, hint?: string) => (
    <div className="space-y-2">
      <Field label={label} hint={hint}>
        <Input readOnly value={value} onFocus={(e) => e.currentTarget.select()} className="font-mono text-sm" />
      </Field>
      <Button variant="secondary" size="sm" onClick={() => void copy(value)}>{button}</Button>
    </div>
  );

  return (
    <Card className="space-y-4">
      <CardHeader
        title={t('st_sc_title')}
        meta={isDbConnected && status !== undefined && !failed ? <Badge tone={active ? 'success' : 'neutral'}>{active ? t('st_sc_active') : t('st_sc_inactive')}</Badge> : undefined}
      />
      <p className="text-sm text-fg-muted">{t('st_sc_desc')}</p>

      {!isDbConnected ? (
        <p className="text-sm text-fg-muted">{t('st_sc_local')}</p>
      ) : failed ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-fg-muted">{t('st_sc_load_failed')}</p>
          <Button variant="secondary" size="sm" icon="refresh" onClick={() => void load()}>{t('ui_retry')}</Button>
        </div>
      ) : (
        <>
          {status && (
            <p className="text-sm text-fg-muted">
              {t('st_sc_since', { date: formatTimestamp(status.created_at, locale) })}{' '}
              {status.last_used_at ? t('st_sc_last_used', { date: formatTimestamp(status.last_used_at, locale) }) : t('st_sc_never_used')}
            </p>
          )}

          {token ? (
            <div className="rounded-md bg-primary-soft p-3">
              {copyField(t('st_sc_header'), `Bearer ${token}`, t('st_sc_copy_header'), t('st_sc_token_hint'))}
            </div>
          ) : (
            active && <p className="text-sm text-fg-muted">{t('st_sc_token_hidden')}</p>
          )}

          <div className="flex flex-wrap gap-2">
            {active ? (
              <>
                <Button variant="secondary" size="sm" icon="refresh" loading={busy} onClick={() => setAsk('renew')}>{t('st_sc_renew')}</Button>
                <Button variant="ghost" size="sm" onClick={() => setAsk('revoke')}>{t('st_sc_revoke')}</Button>
              </>
            ) : (
              status !== undefined && <Button variant="primary" size="sm" loading={busy} onClick={() => void create()}>{t('st_sc_create')}</Button>
            )}
          </div>

          {copyField(t('st_sc_list_url'), listUrl, t('st_sc_copy_list_url'))}
          {copyField(t('st_sc_check_url'), checkUrl, t('st_sc_copy_check_url'), t('st_sc_check_url_hint'))}

          <details className="rounded-md bg-surface-2 px-3 py-2">
            <summary className="cursor-pointer py-1 text-sm font-medium text-fg">{t('st_sc_guide')}</summary>
            <div className="mt-2 space-y-4">
              {GUIDE.map((g) => (
                <section key={g.title} className="space-y-2">
                  <h3 className="text-sm font-medium text-fg">{t(g.title)}</h3>
                  <ol className="list-decimal space-y-2 pl-5 text-sm text-fg">
                    {g.steps.map((k) => <li key={k}>{t(k)}</li>)}
                  </ol>
                </section>
              ))}
            </div>
          </details>
        </>
      )}

      <ConfirmDialog
        open={ask !== null}
        onClose={() => setAsk(null)}
        onConfirm={() => (ask === 'renew' ? create() : revoke())}
        tone={ask === 'renew' ? 'primary' : 'danger'}
        title={ask === 'renew' ? t('st_sc_renew_title') : t('st_sc_revoke_title')}
        description={t('st_sc_breaks')}
        confirmLabel={ask === 'renew' ? t('st_sc_renew') : t('st_sc_revoke')}
      />
    </Card>
  );
}
