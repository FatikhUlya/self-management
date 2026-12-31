'use client';

// Processes Inbox notes one after another: choose what a note is, check the
// filled-in form, save, and the next note comes up. The last step can be undone.
import { useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { TransactionSheet } from '@/components/finance/TransactionSheet';
import { DebtSheet } from '@/components/finance/WealthSheets';
import { ProfileItemSheet } from '@/components/self/ProfileItemSheet';
import { JournalNoteSheet } from './JournalNoteSheet';
import { NoteSheet } from './NoteSheet';
import { ProjectSheet } from './ProjectSheet';
import { TaskSheet } from './TaskSheet';
import { useI18n } from '@/lib/i18n/context';
import type { TranslationKey } from '@/lib/i18n/id';
import type { Json } from '@/lib/supabase/types';
import { readCapture, readCaptureAs } from '@/lib/capture';
import { formatTimestamp, toISODate, todayISO } from '@/lib/date';
import { useTableActions } from '@/lib/data/useTableActions';
import { amountIn, notesStore, type ConvertedTo, type Note } from '@/lib/data/tables/inbox';
import { undoReflection } from '@/lib/data/tables/journals';
import { debtsStore, transactionsStore } from '@/lib/data/tables/money';
import { projectsStore } from '@/lib/data/tables/projects';
import { profileItemsStore } from '@/lib/data/tables/self';
import { tasksStore } from '@/lib/data/tables/tasks';

type Kind = 'task' | 'project' | 'transaction' | 'debt' | 'journal' | 'profile' | 'note';

const CHOICES: { kind: Kind | 'archive'; label: TranslationKey; icon: string }[] = [
  { kind: 'task', label: 'inbox_as_task', icon: 'checkSquare' },
  { kind: 'project', label: 'inbox_as_project', icon: 'folder' },
  { kind: 'transaction', label: 'inbox_as_transaction', icon: 'wallet' },
  { kind: 'debt', label: 'inbox_as_debt', icon: 'receipt' },
  { kind: 'journal', label: 'inbox_as_journal', icon: 'journal' },
  { kind: 'profile', label: 'inbox_as_profile', icon: 'user' },
  { kind: 'note', label: 'inbox_as_note', icon: 'fileText' },
  { kind: 'archive', label: 'inbox_archive', icon: 'package' },
];

interface Step {
  noteId: string;
  message: string;
  undo: () => Promise<void>;
}

interface ProcessNotesProps {
  /** Waiting notes in the order they are shown. */
  notes: Note[];
  /** The note to show; null when closed. */
  current: string | null;
  onChange: (id: string | null) => void;
}

export function ProcessNotes({ notes, current, onChange }: ProcessNotesProps) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const actions = useTableActions(notesStore);
  const [form, setForm] = useState<Kind | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [last, setLast] = useState<Step | null>(null);
  const note = notes.find((n) => n.id === current) ?? null;
  const amount = note ? amountIn(`${note.title} ${note.notes ?? ''}`) : null;
  // The quick-capture rules only suggest a kind and fill in its form; nothing is
  // saved before the form is. "Besok" counts from the day the note was written.
  const day = note?.created_at ? toISODate(new Date(note.created_at)) : todayISO();
  const line = note?.title ?? '';
  const suggested = note ? readCapture(line, day).kind : 'note';
  const task = readCaptureAs('task', line, day);
  const spent = readCaptureAs('transaction', line, day);
  const choices = suggested === 'note' ? CHOICES : [...CHOICES].sort((a, b) => Number(b.kind === suggested) - Number(a.kind === suggested));

  const close = () => {
    setForm(null);
    setSeen([]);
    setLast(null);
    onChange(null);
  };

  /** The next note not handled or skipped yet, from here on, then from the top. */
  const after = (id: string) => {
    const at = notes.findIndex((n) => n.id === id);
    return [...notes.slice(at + 1), ...notes.slice(0, at)].find((n) => !seen.includes(n.id)) ?? null;
  };
  const goOn = (from: Note, step: Step | null) => {
    const next = after(from.id);
    setForm(null);
    if (!next) {
      close();
      if (step) toast.undoable(step.message, { onUndo: () => void step.undo(), onCommit: () => undefined });
      return;
    }
    setSeen((s) => [...s, from.id]);
    setLast(step);
    onChange(next.id);
  };

  /** Takes the note out of the Inbox and offers to put everything back. */
  const finish = async (target: Note, converted: ConvertedTo | null, message: string, removeMade?: () => Promise<unknown>) => {
    const ok = await actions.update(target.id, { status: 'archived', ...(converted ? { converted_to: converted as unknown as Json } : {}) });
    if (!ok) return;
    goOn(target, {
      noteId: target.id,
      message,
      undo: async () => {
        try {
          await removeMade?.();
          await notesStore.update(target.id, { status: 'active', converted_to: target.converted_to, title: target.title, notes: target.notes });
          toast.success(t('inbox_restored'));
        } catch {
          toast.error(t('ui_save_failed'));
        }
      },
    });
  };

  const choose = (kind: Kind | 'archive') => {
    if (!note) return;
    if (kind === 'archive') void finish(note, null, t('inbox_archived'));
    else setForm(kind);
  };
  /** Undo while the next note is open: go back to the one that returned. */
  const undoInPlace = async (step: Step) => {
    setLast(null);
    await step.undo();
    setSeen((s) => s.filter((id) => id !== step.noteId));
    onChange(step.noteId);
  };
  const back = () => setForm(null);
  const is = (kind: Kind) => form === kind && Boolean(note);

  return (
    <>
      <Sheet
        open={Boolean(note) && !form}
        onClose={close}
        title={t('inbox_process_title')}
        description={t('inbox_process_left', { count: notes.length })}
        footer={
          <>
            <Button variant="ghost" onClick={close}>{t('ui_close')}</Button>
            {note && after(note.id) && <Button variant="secondary" onClick={() => goOn(note, null)}>{t('inbox_skip')}</Button>}
          </>
        }
      >
        <div className="space-y-4">
          {last && (
            <p role="status" className="flex items-center justify-between gap-2 rounded-md bg-success-soft py-1 pl-3 pr-1 text-sm text-fg">
              <span>{last.message}</span>
              <Button size="sm" variant="ghost" onClick={() => void undoInPlace(last)}>{t('ui_undo')}</Button>
            </p>
          )}
          {note && (
            <div className="rounded-md bg-surface-2 px-3 py-3">
              <p className="break-words text-base font-medium text-fg">{note.title}</p>
              {note.notes && <p className="mt-1 whitespace-pre-line break-words text-sm text-fg-muted">{note.notes}</p>}
              {note.created_at && <p className="mt-1 text-sm text-fg-muted">{formatTimestamp(note.created_at, locale)}</p>}
            </div>
          )}
          <ul className="grid grid-cols-2 gap-2" aria-label={t('inbox_process_title')}>
            {choices.map((c) => (
              <li key={c.kind}>
                <button
                  type="button"
                  onClick={() => choose(c.kind)}
                  className="flex min-h-14 w-full items-center gap-2 rounded-md border border-border-strong px-3 py-2 text-left text-sm font-medium text-fg hover:bg-surface-2"
                >
                  <Icon name={c.icon} size={18} className="shrink-0 text-fg-muted" />
                  <span className="min-w-0">
                    {t(c.label)}
                    {suggested !== 'note' && c.kind === suggested && <span className="block text-caption text-primary-text">{t('inbox_suggested')}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>

      <TaskSheet
        open={is('task')}
        onClose={back}
        defaults={{ title: task.title, description: note?.notes, due: task.date, start_time: task.start, end_time: task.end }}
        onSaved={(x) => note && void finish(note, { table: 'tasks', id: x.id }, t('inbox_made_task'), () => tasksStore.remove(x.id))}
      />
      <ProjectSheet
        open={is('project')}
        onClose={back}
        initialName={note?.title}
        initialDescription={note?.notes ?? undefined}
        onSaved={(x) => note && void finish(note, { table: 'projects', id: x.id }, t('inbox_made_project'), () => projectsStore.remove(x.id))}
      />
      <TransactionSheet
        open={is('transaction')}
        onClose={back}
        initial={{
          title: spent.title || note?.title,
          notes: note?.notes ?? undefined,
          amount: spent.amount ?? amount,
          type: spent.income ? 'income' : 'expense',
          category: spent.category,
          date: spent.date ?? day,
        }}
        onSaved={(x, made) => note && void finish(note, { table: 'transactions', id: x.id }, t('inbox_made_transaction'), async () => { for (const id of made) await transactionsStore.remove(id); })}
      />
      <DebtSheet
        open={is('debt')}
        onClose={back}
        initial={{ name: note?.title, total: amount }}
        onSaved={(x) => note && void finish(note, { table: 'debts', id: x.id }, t('inbox_made_debt'), () => debtsStore.remove(x.id))}
      />
      <JournalNoteSheet
        open={is('journal')}
        onClose={back}
        note={note}
        onSaved={(x, before) => note && void finish(note, { table: 'journals', id: x.id, date: x.date }, t('inbox_made_journal'), () => undoReflection(x, before))}
      />
      <ProfileItemSheet
        open={is('profile')}
        onClose={back}
        kind="other"
        initial={{ title: note?.title, description: note?.notes ?? undefined }}
        onSaved={(x) => note && void finish(note, { table: 'self_profile_items', id: x.id }, t('inbox_made_profile'), () => profileItemsStore.remove(x.id))}
      />
      <NoteSheet open={is('note')} onClose={back} note={note} keep onSaved={() => note && void finish(note, { table: 'ideas', id: note.id }, t('inbox_kept'))} />
    </>
  );
}
