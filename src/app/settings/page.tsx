'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { GoogleConnectCard } from '@/components/google/GoogleConnect';
import { BackupPanel, download } from '@/components/settings/BackupPanel';
import { ShortcutPanel } from '@/components/settings/ShortcutPanel';
import { useI18n } from '@/lib/i18n/context';
import { useTheme, type ThemePreference } from '@/lib/hooks/useTheme';
import { useAuth } from '@/lib/auth';
import { isGoogleCalendarConfigured } from '@/lib/google/calendar';
import { BACKUP_SCHEMA_VERSION } from '@/lib/backup';
import { todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { accountStore, savePreferences } from '@/lib/data/tables/account';
import { transactionsStore, accountsStore, transactionsCsv } from '@/lib/data/tables/money';
import type { Locale } from '@/lib/i18n/context';

export default function SettingsPage() {
  const { t, locale, setLocale } = useI18n();
  const toast = useToast();
  const { preference, setPreference } = useTheme();
  const { user, signOut, isDbConnected } = useAuth();
  const account = useTable(accountStore).items[0];
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const transactions = useTable(transactionsStore);
  const accounts = useTable(accountsStore).items;

  useEffect(() => {
    setName(account?.display_name ?? '');
  }, [account?.display_name]);

  const changeTheme = (next: ThemePreference) => {
    setPreference(next);
    void savePreferences({ theme: next }).catch(() => toast.error(t('st_sync_failed')));
  };
  const changeLocale = (next: Locale) => {
    setLocale(next);
    void savePreferences({ locale: next }).catch(() => toast.error(t('st_sync_failed')));
  };
  const saveName = async () => {
    if (!account || name.trim() === (account.display_name ?? '')) return;
    try {
      await savePreferences({ display_name: name.trim() || null });
      toast.success(t('st_name_saved'));
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  const exportCsv = () => {
    const rows = transactions.items.filter((x) => (!from || x.date >= from) && (!to || x.date <= to));
    if (!rows.length) {
      toast.info(t('st_csv_empty'));
      return;
    }
    const headers = ['ID', t('ui_date'), t('st_csv_title'), t('st_csv_amount'), t('st_csv_type'), t('st_csv_category'), t('st_csv_account'), t('st_csv_notes')];
    download(`transaksi-${from || 'awal'}-${to || todayISO()}.csv`, transactionsCsv(rows, accounts, headers), 'text/csv;charset=utf-8');
    toast.success(t('st_csv_done', { count: rows.length }));
  };

  const copyDiagnostics = async () => {
    const info = {
      mode: isDbConnected ? 'cloud' : 'local',
      locale,
      theme: preference,
      googleCalendarConfigured: isGoogleCalendarConfigured(),
      backupSchemaVersion: BACKUP_SCHEMA_VERSION,
      screen: `${window.innerWidth}x${window.innerHeight}`,
      at: new Date().toISOString(),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(info, null, 2));
      toast.success(t('st_diagnostics_copied'));
    } catch {
      toast.error(t('st_diagnostics_failed'));
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('settings_title')} />

      <Card className="space-y-4">
        <CardHeader title={t('st_appearance')} />
        <SegmentedControl
          label={t('st_theme')}
          value={preference}
          onChange={changeTheme}
          options={[{ value: 'light', label: t('st_theme_light') }, { value: 'dark', label: t('st_theme_dark') }, { value: 'system', label: t('st_theme_system') }]}
        />
        <p className="text-sm text-fg-muted">{t('st_theme_hint')}</p>
      </Card>

      <Card className="space-y-4">
        <CardHeader title={t('settings_language')} />
        <SegmentedControl label={t('settings_language')} value={locale} onChange={changeLocale} options={[{ value: 'id', label: 'Bahasa Indonesia' }, { value: 'en', label: 'English' }]} />
        <p className="text-sm text-fg-muted">{isDbConnected ? t('st_synced_hint') : t('st_local_hint')}</p>
      </Card>

      <Card className="space-y-4">
        <CardHeader title={t('st_account')} meta={<Badge tone={isDbConnected ? 'success' : 'neutral'}>{isDbConnected ? t('st_mode_cloud') : t('st_mode_local')}</Badge>} />
        {isDbConnected && user ? (
          <>
            <p className="text-sm text-fg">{t('st_signed_in_as', { email: user.email ?? '' })}</p>
            {account && (
              <Field label={t('st_display_name')}>
                <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void saveName()} autoComplete="name" />
              </Field>
            )}
            <Button icon="logOut" onClick={() => void signOut()}>{t('nav_sign_out')}</Button>
          </>
        ) : (
          <p className="text-sm text-fg-muted">{t('st_local_account')}</p>
        )}
      </Card>

      <Card className="space-y-4">
        <CardHeader title={t('st_integrations')} />
        <GoogleConnectCard />
      </Card>

      <ShortcutPanel kind="habits" />

      <ShortcutPanel kind="capture" />

      <BackupPanel />

      <Card className="space-y-4">
        <CardHeader title={t('st_csv')} />
        <p className="text-sm text-fg-muted">{t('st_csv_desc')}</p>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Field label={t('st_csv_from')}>
            <DatePicker value={from} onValueChange={setFrom} showToday={false} />
          </Field>
          <Field label={t('st_csv_to')}>
            <DatePicker value={to} onValueChange={setTo} showToday={false} />
          </Field>
        </div>
        <Button icon="download" onClick={exportCsv} disabled={transactions.status !== 'ready'}>{t('st_csv_export')}</Button>
      </Card>

      <Card className="space-y-3">
        <CardHeader title={t('st_about')} />
        <p className="text-sm text-fg-muted">{t('st_about_desc')}</p>
        <Button icon="fileText" onClick={() => void copyDiagnostics()}>{t('st_copy_diagnostics')}</Button>
      </Card>
    </div>
  );
}
