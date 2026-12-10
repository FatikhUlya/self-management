'use client';

// Connect a source: make its token (shown once), then follow the setup for
// Gmail (an Apps Script in the owner's own Google account), Android
// (a MacroDroid macro per app) or iPhone (a Shortcuts automation with the
// iOS 27 Notification trigger, kind 'webhook'). Needs cloud mode.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/lib/i18n/context';
import type { TranslationKey } from '@/lib/i18n/id';
import { createFinanceSource, INGEST_PATH, type SourceKind } from '@/lib/data/tables/automation';
import { appsScriptSource, APPS_SCRIPT_MANIFEST } from '@/lib/finance-automation/appsScript';

const GMAIL_STEPS: TranslationKey[] = ['auto_gm_1', 'auto_gm_2', 'auto_gm_3', 'auto_gm_4', 'auto_gm_5', 'auto_gm_6', 'auto_gm_7'];
const ANDROID_STEPS: TranslationKey[] = ['auto_md_1', 'auto_md_2', 'auto_md_3', 'auto_md_4', 'auto_md_5', 'auto_md_6', 'auto_md_7'];
const IOS_STEPS: TranslationKey[] = ['auto_ios_1', 'auto_ios_2', 'auto_ios_3', 'auto_ios_4', 'auto_ios_5', 'auto_ios_6', 'auto_ios_7'];
/** What the Shortcut sends; the values come from the Notification trigger and Current Date. */
const IOS_BODY = JSON.stringify({ app: '<Aplikasi / App>', title: '<Judul / Title>', text: '<Isi / Body>', time: '<Tanggal Saat Ini / Current Date, ISO 8601>' }, null, 2);
/** Apps whose notifications are worth a macro (one macro each). */
const ANDROID_APPS = [
  { key: 'dana', label: 'DANA' },
  { key: 'shopeepay', label: 'ShopeePay' },
  { key: 'seabank', label: 'SeaBank' },
  { key: 'jago', label: 'Bank Jago' },
  { key: 'bca', label: 'BCA' },
  { key: 'btn', label: 'BTN' },
];

interface SourceSheetProps {
  kind: SourceKind | null;
  onClose: () => void;
}

export function SourceSheet({ kind, onClose }: SourceSheetProps) {
  const { t } = useI18n();
  const toast = useToast();
  const [name, setName] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    if (!kind) return;
    setName(kind === 'gmail' ? 'Gmail' : kind === 'webhook' ? t('auto_ios_default_name') : t('auto_android_default_name'));
    setToken('');
    setOrigin(window.location.origin);
  }, [kind, t]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kind || !name.trim() || token) return;
    setBusy(true);
    try {
      setToken((await createFinanceSource(kind, name.trim())).token);
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setBusy(false);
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

  const endpoint = `${origin}${INGEST_PATH}`;
  const block = (label: string, value: string, rows?: number) => (
    <div className="space-y-2">
      <Field label={label}>
        {rows ? (
          <Textarea readOnly value={value} rows={rows} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
        ) : (
          <Input readOnly value={value} onFocus={(e) => e.currentTarget.select()} className="font-mono text-sm" />
        )}
      </Field>
      <Button type="button" variant="secondary" size="sm" onClick={() => void copy(value)}>{t('auto_copy')}</Button>
    </div>
  );
  const steps = (list: TranslationKey[]) => (
    <ol className="list-decimal space-y-2 pl-5 text-sm text-fg">
      {list.map((k) => <li key={k}>{t(k)}</li>)}
    </ol>
  );

  return (
    <Sheet
      open={kind !== null}
      onClose={onClose}
      size="lg"
      title={kind === 'gmail' ? t('auto_connect_gmail') : kind === 'webhook' ? t('auto_connect_ios') : t('auto_connect_android')}
      description={kind === 'gmail' ? t('auto_gmail_desc') : kind === 'webhook' ? t('auto_ios_desc') : t('auto_android_desc')}
      onSubmit={create}
      footer={
        token ? (
          <Button type="button" variant="primary" onClick={onClose}>{t('auto_done')}</Button>
        ) : (
          <>
            <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
            <Button type="submit" variant="primary" loading={busy}>{t('auto_make_token')}</Button>
          </>
        )
      }
    >
      {!token ? (
        <div className="space-y-4">
          <Field label={t('auto_source_name')} required>
            <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </Field>
          <p className="text-sm text-fg-muted">{kind === 'gmail' ? t('auto_gmail_privacy') : kind === 'webhook' ? t('auto_ios_privacy') : t('auto_android_privacy')}</p>
        </div>
      ) : (
        <div className="space-y-5">
          <p className="rounded-md bg-primary-soft px-3 py-2 text-sm text-fg">{t('auto_token_once')}</p>
          {kind === 'gmail' ? (
            <>
              {steps(GMAIL_STEPS)}
              {block(t('auto_gm_code'), appsScriptSource(endpoint, token), 10)}
              {block(t('auto_gm_manifest'), APPS_SCRIPT_MANIFEST, 6)}
            </>
          ) : kind === 'webhook' ? (
            <>
              {steps(IOS_STEPS)}
              {block(t('auto_ios_url'), endpoint)}
              {block(t('auto_md_header'), `Bearer ${token}`)}
              {block(t('auto_ios_body'), IOS_BODY, 6)}
            </>
          ) : (
            <>
              {steps(ANDROID_STEPS)}
              {block(t('auto_md_header'), `Bearer ${token}`)}
              <section className="space-y-3">
                <h3 className="text-sm font-medium text-fg">{t('auto_md_urls')}</h3>
                {ANDROID_APPS.map((a) => (
                  <div key={a.key}>{block(a.label, `${endpoint}?app=${a.key}`)}</div>
                ))}
              </section>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
