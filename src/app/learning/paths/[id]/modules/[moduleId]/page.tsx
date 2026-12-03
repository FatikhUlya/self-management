'use client';

import { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { useParams } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ModuleSheet } from '@/components/learning/ModuleSheet';
import { useT } from '@/lib/i18n/context';
import { safeExternalUrl } from '@/lib/utils';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { subjectsStore, modulesStore, modulesOf } from '@/lib/data/tables/learning';

export default function ModulePage() {
  const t = useT();
  const { id, moduleId } = useParams<{ id: string; moduleId: string }>();
  const subjects = useTable(subjectsStore);
  const modules = useTable(modulesStore);
  const actions = useTableActions(modulesStore);
  const [editing, setEditing] = useState(false);

  const list = useMemo(() => modulesOf(modules.items, id), [modules.items, id]);
  const index = list.findIndex((m) => m.id === moduleId);
  const mod = list[index];
  const subject = subjects.items.find((s) => s.id === id);
  const back = `/learning/paths/${id}`;
  const html = useMemo(() => (mod?.content_material ? DOMPurify.sanitize(mod.content_material) : ''), [mod?.content_material]);

  if (subjects.status === 'error' || modules.status === 'error') {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('ln_modules')} back={back} />
        <ErrorState description={(subjects.error ?? modules.error)?.message} onRetry={() => void Promise.all([subjectsStore.reload(), modulesStore.reload()])} />
      </div>
    );
  }
  if (subjects.status !== 'ready' || modules.status !== 'ready') {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('ln_modules')} back={back} />
        <SkeletonList rows={4} label={t('ui_loading')} />
      </div>
    );
  }
  if (!mod) {
    return (
      <div className="mx-auto max-w-content space-y-5">
        <PageHeader title={t('ln_modules')} back={back} />
        <EmptyState icon="search" title={t('ln_module_not_found')} action={{ label: t('ui_back'), href: subject ? back : '/learning/paths' }} />
      </div>
    );
  }

  const video = safeExternalUrl(mod.content_video_link);
  const image = safeExternalUrl(mod.content_image_url);
  const prev = list[index - 1];
  const next = list[index + 1];

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={mod.title}
        description={subject ? t('ln_module_of', { n: index + 1, total: list.length, path: subject.title }) : undefined}
        back={back}
        actions={<Button variant="secondary" icon="edit" onClick={() => setEditing(true)}>{t('ui_edit')}</Button>}
      />

      <Card className="space-y-5">
        <Checkbox
          checked={Boolean(mod.is_completed)}
          onCheckedChange={(v) => void actions.update(mod.id, { is_completed: v })}
          label={t('ln_mark_done')}
        />
        {html ? (
          <div className="quill-content-override prose prose-sm max-w-none text-fg dark:prose-invert sm:prose-base" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <p className="text-sm text-fg-muted">{t('ln_no_material')}</p>
        )}
        {(video || image) && (
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            {video && <Button variant="secondary" icon="playCircle" href={video} external>{t('ln_watch_video')}</Button>}
            {image && <Button variant="secondary" icon="image" href={image} external>{t('ln_view_image')}</Button>}
          </div>
        )}
      </Card>

      <nav aria-label={t('ln_module_nav')} className="flex flex-wrap justify-between gap-2">
        {prev ? <Button variant="ghost" icon="arrowLeft" href={`/learning/paths/${id}/modules/${prev.id}`}>{prev.title}</Button> : <span />}
        {next && <Button variant="ghost" iconRight="arrowRight" href={`/learning/paths/${id}/modules/${next.id}`}>{next.title}</Button>}
      </nav>

      <ModuleSheet open={editing} module={mod} subjectId={id} nextOrder={list.length} onClose={() => setEditing(false)} />
    </div>
  );
}
