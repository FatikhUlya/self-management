'use client';

// Tentang Saya: profile, principles, compass, active goals and active projects
// on one page, to read or to export as Markdown for use elsewhere. Money,
// health and the journal are off again on every visit.
import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Checkbox';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { SelfNav } from '@/components/self/SelfNav';
import { download } from '@/components/settings/BackupPanel';
import { ABOUT_HREF, ABOUT_LABEL, ABOUT_SECTIONS, PRIVATE_SECTIONS, aboutMarkdown, aboutSection, type AboutId } from '@/lib/about';
import { useTable } from '@/lib/data/store';
import { healthProfileStore, weightLogsStore, workoutsStore } from '@/lib/data/tables/health';
import { journalsStore } from '@/lib/data/tables/journals';
import { lifeGoalsStore, profileStore } from '@/lib/data/tables/lifeGoals';
import { accountsStore, transactionsStore } from '@/lib/data/tables/money';
import { principlesStore } from '@/lib/data/tables/principles';
import { projectsStore } from '@/lib/data/tables/projects';
import { profileItemsStore } from '@/lib/data/tables/self';
import { tasksStore } from '@/lib/data/tables/tasks';
import { formatDate, todayISO } from '@/lib/date';
import { useI18n } from '@/lib/i18n/context';

const STORES = {
  profile: [profileItemsStore],
  principles: [principlesStore],
  compass: [profileStore],
  goals: [lifeGoalsStore],
  projects: [projectsStore, tasksStore],
  finance: [accountsStore, transactionsStore],
  health: [healthProfileStore, weightLogsStore, workoutsStore],
  journal: [journalsStore],
} as const;

export default function AboutPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const [chosen, setChosen] = useState<AboutId[]>(ABOUT_SECTIONS.filter((id) => !PRIVATE_SECTIONS.includes(id)));

  const data = {
    profile: useTable(profileItemsStore).items,
    principles: useTable(principlesStore).items,
    compass: useTable(profileStore).items[0]?.data,
    goals: useTable(lifeGoalsStore).items,
    projects: useTable(projectsStore).items,
    tasks: useTable(tasksStore).items,
    transactions: useTable(transactionsStore).items,
    accounts: useTable(accountsStore).items,
    health: useTable(healthProfileStore).items[0],
    weights: useTable(weightLogsStore).items,
    workouts: useTable(workoutsStore).items,
    journals: useTable(journalsStore).items,
  };

  const shown = ABOUT_SECTIONS.filter((id) => chosen.includes(id));
  const stores = shown.flatMap((id) => [...STORES[id]]);
  const failed = stores.filter((s) => s.getSnapshot().status === 'error');
  const loading = stores.some((s) => s.getSnapshot().status !== 'ready');
  const sections = loading ? [] : shown.map((id) => aboutSection(id, data, t, locale, today));
  const empty = sections.every((s) => s.groups.length === 0);
  const withPrivate = shown.some((id) => PRIVATE_SECTIONS.includes(id));

  const markdown = () => aboutMarkdown(t('ab_title'), t('ab_made', { date: formatDate(today, locale, 'long') }), sections);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown());
      toast.success(t('ab_copied'));
    } catch {
      toast.error(t('ln_copy_failed'));
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_self')} />
      <SelfNav />

      <Card as="section" aria-labelledby="ab-export">
        <h2 id="ab-export" className="text-title-sm text-fg">{t('ab_title')}</h2>
        <p className="mt-1 text-sm text-fg-muted">{t('ab_hint')}</p>
        <div role="group" aria-label={t('ab_choose')} className="mt-3 grid gap-x-8 sm:grid-cols-2">
          {ABOUT_SECTIONS.map((id) => (
            <Switch
              key={id}
              checked={chosen.includes(id)}
              onCheckedChange={(on) => setChosen((c) => (on ? [...c, id] : c.filter((x) => x !== id)))}
              label={t(ABOUT_LABEL[id])}
            />
          ))}
        </div>
        <p role="status" className="mt-3 text-sm text-fg-muted">{t(withPrivate ? 'ab_private_on' : 'ab_private_off')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" icon="download" disabled={loading || empty} onClick={() => download(`${t('ab_file')}-${today}.md`, markdown(), 'text/markdown;charset=utf-8')}>
            {t('ab_download')}
          </Button>
          <Button variant="secondary" icon="fileText" disabled={loading || empty} onClick={() => void copy()}>{t('ab_copy')}</Button>
        </div>
      </Card>

      {failed.length > 0 ? (
        <ErrorState description={failed[0].getSnapshot().error?.message} onRetry={() => void Promise.all(failed.map((s) => s.reload()))} />
      ) : loading ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        sections.map((s) => (
          <Card key={s.id} as="section" aria-label={s.title}>
            <CardHeader title={s.title} meta={<Button href={ABOUT_HREF[s.id]} variant="ghost" size="sm" iconRight="arrowRight" aria-label={t('ab_open', { name: s.title })}>{t('ab_change')}</Button>} />
            {s.groups.length === 0 ? (
              <p className="text-sm text-fg-muted">
                {t('ab_empty')} <Link href={ABOUT_HREF[s.id]} className="text-primary-text underline">{t('ab_fill')}</Link>
              </p>
            ) : (
              <div className="space-y-4">
                {s.groups.map((g, i) => (
                  <div key={g.title ?? i}>
                    {g.title && <h3 className="mb-1 text-sm font-medium text-fg-muted">{g.title}</h3>}
                    <ul className="space-y-2">
                      {g.lines.map((l, n) => (
                        <li key={n} className="break-words">
                          <p className="whitespace-pre-wrap text-base text-fg">{l.text}</p>
                          {l.detail && <p className="whitespace-pre-wrap text-sm text-fg-muted">{l.detail}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))
      )}
    </div>
  );
}
