'use client';

import { useParams } from 'next/navigation';
import { AssessmentForm } from '@/components/self/AssessmentForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { snapshotsStore, snapshotDomainsStore, domainsOfSnapshot } from '@/lib/data/tables/self';

export default function EditAssessmentPage() {
  const t = useT();
  const { id } = useParams() as { id: string };
  const snapshots = useTable(snapshotsStore);
  const domains = useTable(snapshotDomainsStore);
  const failed = [snapshots, domains].find((s) => s.status === 'error');
  const snapshot = snapshots.items.find((s) => s.id === id);

  if (failed) return <ErrorState description={failed.error?.message} onRetry={() => void Promise.all([snapshotsStore.reload(), snapshotDomainsStore.reload()])} />;
  if (snapshots.status !== 'ready' || domains.status !== 'ready') return <SkeletonList rows={4} label={t('ui_loading')} />;
  if (!snapshot) {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('sf_edit_assessment')} back="/self/assessments" />
        <EmptyState icon="search" title={t('sf_assessment_missing')} action={{ label: t('sf_back_to_assessments'), href: '/self/assessments' }} />
      </div>
    );
  }
  return <AssessmentForm snapshot={snapshot} domains={domainsOfSnapshot(domains.items, id)} />;
}
