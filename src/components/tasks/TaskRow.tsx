'use client';

// One task in a list: check it off in one tap, open it to edit.
import { ListItem } from '@/components/ui/ListItem';
import { Checkbox } from '@/components/ui/Checkbox';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, formatTime } from '@/lib/date';
import type { TableActions } from '@/lib/data/useTableActions';
import { type Task, TASK_PRIORITY_LABEL, type TaskPriority } from '@/lib/data/tables/tasks';

interface TaskRowProps {
  task: Task;
  actions: TableActions<'tasks'>;
  onOpen: (task: Task) => void;
  projectName?: string | null;
  /** Show the date in the second line (lists not grouped by date). */
  showDate?: boolean;
  today: string;
}

export function TaskRow({ task, actions, onOpen, projectName, showDate, today }: TaskRowProps) {
  const { t, locale } = useI18n();
  const done = task.status === 'done';
  const cancelled = task.status === 'cancelled';
  const overdue = !done && !cancelled && Boolean(task.due) && task.due! < today;

  const toggle = (checked: boolean) => {
    void actions.update(task.id, checked
      ? { status: 'done', completed_at: new Date().toISOString() }
      : { status: 'todo', completed_at: null });
  };

  const meta = [
    projectName ? <span key="p" className="inline-flex items-center gap-1"><Icon name="folder" size={14} />{projectName}</span> : null,
    showDate && task.due ? (
      <span key="d" className={overdue ? 'text-danger' : undefined}>{formatDate(task.due, locale, 'short')}</span>
    ) : null,
    task.start_time ? (
      <span key="t" className="inline-flex items-center gap-1">
        <Icon name="clock" size={14} />
        {formatTime(task.start_time, locale)}
        {task.end_time ? `–${formatTime(task.end_time, locale)}` : ''}
      </span>
    ) : null,
    task.status === 'doing' ? <Badge key="s" tone="primary">{t('task_status_doing')}</Badge> : null,
    cancelled ? <Badge key="c">{t('task_status_cancelled')}</Badge> : null,
  ].filter(Boolean);

  return (
    <ListItem
      title={task.title}
      done={done || cancelled}
      meta={meta.length ? meta : undefined}
      leading={
        <Checkbox
          checked={done}
          onCheckedChange={toggle}
          disabled={cancelled}
          aria-label={done ? t('task_mark_open', { title: task.title }) : t('task_mark_done', { title: task.title })}
          size="lg"
        />
      }
      trailing={task.priority === 'High' && !done && !cancelled ? <Badge tone="danger">{t(TASK_PRIORITY_LABEL[task.priority as TaskPriority])}</Badge> : undefined}
      onClick={() => onOpen(task)}
      actions={[
        { label: t('ui_edit'), icon: 'edit', onSelect: () => onOpen(task) },
        ...(task.due !== today && !done && !cancelled
          ? [{ label: t('task_move_today'), icon: 'calendar', onSelect: () => void actions.update(task.id, { due: today }) }]
          : []),
        { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(task.id, t('task_deleted', { title: task.title })) },
      ]}
    />
  );
}
