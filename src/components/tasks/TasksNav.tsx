'use client';

import { SubNav } from '@/components/ui/SubNav';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { notesStore } from '@/lib/data/tables/inbox';

/** Tabs of the Tasks module: List · Calendar · Projects · Inbox (count). */
export function TasksNav() {
  const t = useT();
  const notes = useTable(notesStore).items;
  const inbox = notes.filter((n) => n.status !== 'archived').length;
  return (
    <SubNav
      label={t('mod_tasks')}
      items={[
        { href: '/tasks', label: t('task_tab_list') },
        { href: '/tasks/calendar', label: t('task_tab_calendar') },
        { href: '/tasks/projects', label: t('task_tab_projects') },
        { href: '/tasks/inbox', label: t('task_tab_inbox'), count: inbox || undefined },
      ]}
    />
  );
}
