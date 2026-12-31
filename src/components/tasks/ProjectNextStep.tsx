'use client';

// What a project needs next: its first task, or a decision that it is done.
// The status never changes by itself.
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import { projectsStore, type Project } from '@/lib/data/tables/projects';
import { cn } from '@/lib/utils';

interface ProjectNextStepProps {
  project: Project;
  /** Tasks that count: everything but cancelled ones. */
  total: number;
  done: number;
  onAddTask: () => void;
  className?: string;
}

export function ProjectNextStep({ project, total, done, onAddTask, className }: ProjectNextStepProps) {
  const t = useT();
  const toast = useToast();
  const actions = useTableActions(projectsStore);
  if ((project.status ?? 'active') !== 'active' || (total > 0 && done < total)) return null;

  const finish = async () => {
    const before = project.status;
    if (!(await actions.update(project.id, { status: 'done' }))) return;
    toast.undoable(t('proj_marked_done', { name: project.name }), {
      onUndo: () => void actions.update(project.id, { status: before }),
      onCommit: () => undefined,
    });
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', className)}>
      {total === 0 ? (
        <Button size="sm" icon="plus" onClick={onAddTask}>{t('proj_first_task')}</Button>
      ) : (
        <>
          <span className="text-sm text-fg-muted">{t('proj_all_done')}</span>
          <Button size="sm" icon="check" onClick={() => void finish()}>{t('proj_mark_done')}</Button>
        </>
      )}
    </div>
  );
}
