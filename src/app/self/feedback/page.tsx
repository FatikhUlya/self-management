'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { SelfNav } from '@/components/self/SelfNav';
import { FeedbackRequestSheet } from '@/components/self/FeedbackRequestSheet';
import { FeedbackResultsSheet, copyLink } from '@/components/self/FeedbackResultsSheet';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  feedbackRequestsStore, feedbackResponsesStore, privacyOf, isOpen, domainsOf, domainLabel, type FeedbackRequest,
} from '@/lib/data/tables/self';

export default function FeedbackPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const requests = useTable(feedbackRequestsStore);
  const responses = useTable(feedbackResponsesStore);
  const actions = useTableActions(feedbackRequestsStore);
  const [editing, setEditing] = useState<{ request?: FeedbackRequest } | null>(null);
  const [viewing, setViewing] = useState<FeedbackRequest | null>(null);
  const [deleting, setDeleting] = useState<FeedbackRequest | null>(null);

  const countOf = (r: FeedbackRequest) => responses.items.filter((x) => x.request_id === r.id).length;
  const [open, closed] = useMemo(() => [requests.items.filter(isOpen), requests.items.filter((r) => !isOpen(r))], [requests.items]);

  const setStatus = async (r: FeedbackRequest, status: 'open' | 'closed') => {
    const ok = await actions.update(r.id, { status });
    if (ok) toast.success(status === 'closed' ? t('sf_request_closed') : t('sf_request_reopened'));
  };
  const remove = (r: FeedbackRequest) => {
    if (countOf(r) > 0) setDeleting(r);
    else actions.remove(r.id, t('sf_request_deleted', { name: r.title }));
  };

  const row = (r: FeedbackRequest) => {
    const n = countOf(r);
    const late = isOpen(r) && r.deadline && r.deadline < today;
    return (
      <ListItem
        key={r.id}
        title={r.title}
        meta={[
          <span key="n">{t('sf_responses_count', { count: n })}</span>,
          <Badge key="p">{privacyOf(r) === 'anonymous' ? t('sf_privacy_anonymous') : t('sf_privacy_required')}</Badge>,
          r.deadline ? <span key="d" className={late ? 'text-danger' : undefined}>{t('sf_until', { date: formatDate(r.deadline, locale, 'medium') })}</span> : null,
          <span key="a" className="line-clamp-1 w-full">{domainsOf(r.domains).map((k) => domainLabel(t, k)).join(', ')}</span>,
        ]}
        onClick={() => setViewing(r)}
        actions={[
          { label: t('sf_view_responses'), icon: 'eye', onSelect: () => setViewing(r) },
          ...(isOpen(r) ? [{ label: t('sf_copy_link'), icon: 'link', onSelect: () => void copyLink(r.token, toast, t) }] : []),
          { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing({ request: r }) },
          isOpen(r)
            ? { label: t('sf_close_request'), icon: 'x', onSelect: () => void setStatus(r, 'closed') }
            : { label: t('sf_reopen_request'), icon: 'refresh', onSelect: () => void setStatus(r, 'open') },
          { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => remove(r) },
        ]}
      />
    );
  };

  const failed = [requests, responses].find((s) => s.status === 'error');

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_self')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing({})}>{t('sf_new_request')}</Button>} />
      <SelfNav />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => void Promise.all([feedbackRequestsStore.reload(), feedbackResponsesStore.reload()])} />
      ) : requests.status !== 'ready' || responses.status !== 'ready' ? (
        <SkeletonList rows={3} label={t('ui_loading')} />
      ) : requests.items.length === 0 ? (
        <EmptyState icon="mail" title={t('sf_feedback_empty')} description={t('sf_feedback_empty_hint')} action={{ label: t('sf_new_request'), onClick: () => setEditing({}), icon: 'plus' }} />
      ) : (
        <div className="space-y-5">
          {open.length > 0 && (
            <ListSection title={t('sf_requests_open')} meta={String(open.length)}>
              <List label={t('sf_requests_open')}>{open.map(row)}</List>
            </ListSection>
          )}
          {closed.length > 0 && (
            <ListSection title={t('sf_requests_closed')} meta={String(closed.length)}>
              <List label={t('sf_requests_closed')}>{closed.map(row)}</List>
            </ListSection>
          )}
        </div>
      )}

      <FeedbackRequestSheet
        open={editing !== null}
        request={editing?.request}
        hasResponses={editing?.request ? countOf(editing.request) > 0 : false}
        onClose={() => setEditing(null)}
        onCreated={(r) => {
          toast.success(t('sf_request_created'));
          setViewing(r);
        }}
      />
      <FeedbackResultsSheet open={viewing !== null} request={viewing ? requests.items.find((r) => r.id === viewing.id) ?? viewing : null} onClose={() => setViewing(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await feedbackRequestsStore.remove(deleting.id);
            toast.success(t('sf_request_deleted', { name: deleting.title }));
          } catch {
            toast.error(t('ui_delete_failed'));
          }
          setDeleting(null);
        }}
        title={t('sf_delete_request_title')}
        description={deleting ? t('sf_delete_request_desc', { count: countOf(deleting) }) : undefined}
        confirmLabel={t('ui_delete')}
      />
    </div>
  );
}
