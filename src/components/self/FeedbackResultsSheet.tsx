'use client';

// What people answered to one request: the average per area next to the
// latest own rating, then every strength and growth note.
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/lib/i18n/context';
import { formatTimestamp } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import {
  feedbackResponsesStore, feedbackResponseDomainsStore, snapshotsStore, snapshotDomainsStore, domainsOf, domainLabel, average, feedbackUrl, isOpen,
  FEEDBACK_MIN_RESPONSES, type FeedbackRequest,
} from '@/lib/data/tables/self';

const one = (n: number) => n.toFixed(1).replace(/\.0$/, '');

export async function copyLink(token: string, toast: ReturnType<typeof useToast>, t: (k: 'sf_link_copied' | 'sf_link_copy_failed') => string) {
  try {
    await navigator.clipboard.writeText(feedbackUrl(token));
    toast.success(t('sf_link_copied'));
  } catch {
    toast.error(t('sf_link_copy_failed'));
  }
}

export function FeedbackResultsSheet({ open, onClose, request }: { open: boolean; onClose: () => void; request: FeedbackRequest | null }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const responses = useTable(feedbackResponsesStore).items;
  const answers = useTable(feedbackResponseDomainsStore).items;
  const snapshots = useTable(snapshotsStore).items;
  const ownDomains = useTable(snapshotDomainsStore).items;
  if (!request) return null;

  const mine = responses.filter((r) => r.request_id === request.id).sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  const ids = new Set(mine.map((r) => r.id));
  const mineAnswers = answers.filter((a) => ids.has(a.response_id));
  const nameOf = (responseId: string) => mine.find((r) => r.id === responseId)?.respondent_name?.trim() || '';
  const domains = [...domainsOf(request.domains), ...Array.from(new Set(mineAnswers.map((a) => a.domain_key))).filter((k) => !domainsOf(request.domains).includes(k))];
  // The latest own rating of each area, to compare with.
  const latestOwn = (key: string) => {
    const latest = [...snapshots].sort((a, b) => b.period_start.localeCompare(a.period_start)).find((s) => ownDomains.some((d) => d.snapshot_id === s.id && d.domain_key === key));
    return latest ? ownDomains.find((d) => d.snapshot_id === latest.id && d.domain_key === key)?.rating ?? null : null;
  };

  return (
    <Sheet open={open} onClose={onClose} title={request.title} size="lg" footer={<Button variant="ghost" onClick={onClose}>{t('ui_close')}</Button>}>
      <div className="space-y-5">
        {isOpen(request) && (
          <div className="flex items-end gap-2">
            <Field label={t('sf_share_link')} className="min-w-0 flex-1">
              <Input readOnly value={feedbackUrl(request.token)} onFocus={(e) => e.currentTarget.select()} />
            </Field>
            <Button icon="link" onClick={() => void copyLink(request.token, toast, t)}>{t('sf_copy')}</Button>
          </div>
        )}

        {mine.length === 0 ? (
          <EmptyState compact icon="mail" title={t('sf_no_responses')} description={t('sf_no_responses_hint')} />
        ) : (
          <>
            <p className="text-sm text-fg-muted">
              {t('sf_responses_count', { count: mine.length })}
              {mine.length < FEEDBACK_MIN_RESPONSES ? ` · ${t('sf_few_responses', { min: FEEDBACK_MIN_RESPONSES })}` : ''}
            </p>
            {domains.map((key) => {
              const list = mineAnswers.filter((a) => a.domain_key === key);
              if (!list.length) return null;
              const avg = average(list.map((a) => a.rating))!;
              const own = latestOwn(key);
              const notes = (field: 'strength_observation' | 'growth_observation') => list.filter((a) => a[field]?.trim());
              return (
                <section key={key} className="space-y-2 border-t border-border pt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-title-sm text-fg">{domainLabel(t, key)}</h3>
                    <p className="text-sm tabular-nums text-fg-muted">
                      {t('sf_others_avg', { n: one(avg) })}
                      {own !== null ? ` · ${t('sf_own_rating', { n: own })}` : ''}
                    </p>
                  </div>
                  {(['strength_observation', 'growth_observation'] as const).map((field) =>
                    notes(field).length ? (
                      <div key={field}>
                        <h4 className="text-sm font-medium text-fg">{field === 'strength_observation' ? t('sf_strengths_said') : t('sf_growth_said')}</h4>
                        <ul className="mt-1 space-y-1 text-sm text-fg">
                          {notes(field).map((a) => (
                            <li key={a.id} className="whitespace-pre-wrap rounded-md bg-surface-2 px-3 py-2">
                              {a[field]}
                              {nameOf(a.response_id) ? <span className="mt-0.5 block text-caption text-fg-muted">— {nameOf(a.response_id)}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null,
                  )}
                </section>
              );
            })}
            <p className="text-caption text-fg-muted">{t('sf_last_response', { time: mine[0].created_at ? formatTimestamp(mine[0].created_at, locale) : '–' })}</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
