'use client';

// "Add a task quickly…": type a title, press Enter. Nothing else is asked.
// With onDetail, a "Detail" button hands the typed title to the full form.
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useT } from '@/lib/i18n/context';
import type { NewItem } from '@/lib/data/store';
import type { TableActions } from '@/lib/data/useTableActions';

interface QuickTaskInputProps {
  actions: TableActions<'tasks'>;
  /** Due date, project … for the new task. */
  defaults?: Partial<NewItem<'tasks'>>;
  placeholder?: string;
  /** Opens the full form with the typed title; call `clear` once it is saved. */
  onDetail?: (title: string, clear: () => void) => void;
}

export function QuickTaskInput({ actions, defaults, placeholder, onDetail }: QuickTaskInputProps) {
  const t = useT();
  const [title, setTitle] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (!value) return;
    setTitle('');
    const saved = await actions.add({ title: value, status: 'todo', priority: 'Medium', ...defaults });
    if (!saved) setTitle(value);
  };

  return (
    <form onSubmit={submit} className="flex gap-2">
      <div className="relative min-w-0 flex-1">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={placeholder ?? t('task_quick_placeholder')}
          aria-label={t('task_quick_label')}
          enterKeyHint="done"
          className="pr-20"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-caption text-fg-muted" aria-hidden="true">
          Enter
        </span>
      </div>
      {onDetail && (
        <Button type="button" variant="secondary" onClick={() => onDetail(title.trim(), () => setTitle(''))}>
          {t('task_quick_detail')}
        </Button>
      )}
    </form>
  );
}
