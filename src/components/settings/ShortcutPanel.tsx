'use client';

// Settings › the two iPhone Shortcuts: make or revoke the token of each, and
// how to build it. "habits" lists today's habits and checks one off (run by
// Back Tap); "capture" adds what was typed or said to the Inbox.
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
import { SHORTCUT_PATH, createShortcutToken, getShortcutStatus, revokeShortcutToken, type ShortcutKind, type ShortcutStatus } from '@/lib/data/shortcut';

interface PanelTexts {
  title: TranslationKey;
  desc: TranslationKey;
  local: TranslationKey;
  loadFailed: TranslationKey;
  tokenHint: TranslationKey;
  url: TranslationKey;
  guide: { title: TranslationKey; steps: TranslationKey[] }[];
}

const TEXTS: Record<ShortcutKind, PanelTexts> = {
  habits: {
    title: 'st_sc_title',
    desc: 'st_sc_desc',
    local: 'st_sc_local',
    loadFailed: 'st_sc_load_failed',
    tokenHint: 'st_sc_token_hint',
    url: 'st_sc_list_url',
    guide: [
      { title: 'st_sc_g1', steps: ['st_sc_a1', 'st_sc_a2'] },
      { title: 'st_sc_g2', steps: ['st_sc_b1', 'st_sc_b2', 'st_sc_b3', 'st_sc_b4', 'st_sc_b5', 'st_sc_b6', 'st_sc_b7', 'st_sc_b8', 'st_sc_b9'] },
      { title: 'st_sc_g3', steps: ['st_sc_c1', 'st_sc_c2', 'st_sc_c3'] },
      { title: 'st_sc_g4', steps: ['st_sc_d1', 'st_sc_d2', 'st_sc_d3'] },
    ],
  },
  capture: {
    title: 'st_cp_title',
    desc: 'st_cp_desc',
    local: 'st_sc_local',
    loadFailed: 'st_cp_load_failed',
    tokenHint: 'st_cp_token_hint',
    url: 'st_cp_url',
    guide: [
      { title: 'st_sc_g1', steps: ['st_sc_a1', 'st_sc_a2'] },
      { title: 'st_cp_g2', steps: ['st_cp_b1', 'st_cp_b2', 'st_cp_b3', 'st_cp_b4', 'st_cp_b5', 'st_cp_b6', 'st_cp_b7'] },
      { title: 'st_cp_g3', steps: ['st_cp_c1', 'st_cp_c2', 'st_cp_c3', 'st_cp_c4'] },
      { title: 'st_sc_g4', steps: ['st_cp_d1', 'st_cp_d2', 'st_cp_d3'] },
    ],
  },
};

export function ShortcutPanel({ kind }: { kind: ShortcutKind }) {
  const text = TEXTS[kind];
  const { t, locale } = useI18n();
  const toast = useToast();
  const { isDbConnected } = useAuth();
  const [status, setStatus] = useState<ShortcutStatus | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<'renew' | 'revoke' | null>(null);
  const [listUrl, setListUrl] = useState(SHORTCUT_PATH[kind]);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setStatus(await getShortcutStatus(kind));
    } catch {
      setFailed(true);
    }
  }, [kind]);

  useEffect(() => {
    const address = `${window.location.origin}${SHORTCUT_PATH[kind]}`;
    // Habits: the phone's time zone rides along, so the server knows which day "today" is.
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    setListUrl(kind === 'habits' ? `${address}?tz=${encodeURIComponent(tz)}` : address);
    if (isDbConnected) void load();
  }, [isDbConnected, load, kind]);

  const create = async () => {
    setBusy(true);
    try {
      setToken(await createShortcutToken(kind));
      await load();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    try {
      await revokeShortcutToken(kind);
      setToken('');
      await load();
      toast.success(t('st_sc_revoked'));
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('st_sc_copied'));
    } catch {
      toast.error(t('st_diagnostics_failed'));
    }
  };

  const active = Boolean(status);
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
        title={t(text.title)}
        meta={isDbConnected && status !== undefined && !failed ? <Badge tone={active ? 'success' : 'neutral'}>{active ? t('st_sc_active') : t('st_sc_inactive')}</Badge> : undefined}
      />
      <p className="text-sm text-fg-muted">{t(text.desc)}</p>

      {!isDbConnected ? (
        <p className="text-sm text-fg-muted">{t(text.local)}</p>
      ) : failed ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-fg-muted">{t(text.loadFailed)}</p>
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
              {copyField(t('st_sc_header'), `Bearer ${token}`, t('st_sc_copy_header'), t(text.tokenHint))}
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

          {copyField(t(text.url), listUrl, t('st_sc_copy_list_url'))}

          <details className="rounded-md bg-surface-2 px-3 py-2">
            <summary className="cursor-pointer py-1 text-sm font-medium text-fg">{t('st_sc_guide')}</summary>
            <div className="mt-2 space-y-4">
              {text.guide.map((g) => (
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
