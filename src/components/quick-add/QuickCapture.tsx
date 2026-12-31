'use client';

// One field for anything: "makan siang 15rb", "revisi denah besok jam 9".
// Shows what the line will become; the choice can be changed, and the form
// that opens next is where it is confirmed and saved.
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TransactionSheet } from '@/components/finance/TransactionSheet';
import { NoteSheet } from '@/components/tasks/NoteSheet';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { CAPTURE_KINDS, readCapture, readCaptureAs, type Capture, type CaptureKind } from '@/lib/capture';
import { categoryLabel } from '@/lib/data/tables/money';
import { formatDate, formatTime, todayISO } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { useI18n } from '@/lib/i18n/context';

const KIND_LABEL = { transaction: 'qa_transaction', task: 'qa_task', note: 'qc_note' } as const;

interface QuickCaptureProps {
  text: string;
  onText: (text: string) => void;
  onContinue: (draft: Capture) => void;
}

export function QuickCapture({ text, onText, onContinue }: QuickCaptureProps) {
  const { t, locale } = useI18n();
  const [chosen, setChosen] = useState<CaptureKind | null>(null);
  const today = todayISO();
  const typed = Boolean(text.trim());
  const draft = chosen ? readCaptureAs(chosen, text, today) : readCapture(text, today);

  const facts = [
    draft.kind === 'transaction' && draft.amount ? formatMoney(draft.amount, locale) : null,
    draft.kind === 'transaction' && draft.category ? categoryLabel(draft.category, t) : null,
    draft.kind !== 'note' && draft.date ? formatDate(draft.date, locale, 'medium') : null,
    draft.kind === 'task' && draft.start ? [draft.start, draft.end].filter(Boolean).map((x) => formatTime(x!, locale)).join('–') : null,
  ].filter(Boolean);

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (typed) onContinue(draft);
      }}
    >
      <Field label={t('qc_label')} hint={typed ? undefined : t('qc_hint')}>
        <Input
          value={text}
          onChange={(e) => {
            onText(e.target.value);
            if (!e.target.value.trim()) setChosen(null);
          }}
          enterKeyHint="next"
          autoComplete="off"
        />
      </Field>
      {typed && (
        <>
          <SegmentedControl
            label={t('qc_kind')}
            value={draft.kind}
            onChange={setChosen}
            options={CAPTURE_KINDS.map((k) => ({ value: k, label: t(KIND_LABEL[k]) }))}
          />
          <div className="flex items-center gap-3">
            <p role="status" className="min-w-0 flex-1 break-words text-sm text-fg-muted">
              {[draft.title, ...facts].filter(Boolean).join(' · ')}
            </p>
            <Button type="submit" variant="primary">{t('qc_continue')}</Button>
          </div>
        </>
      )}
    </form>
  );
}

/** The form a draft is confirmed in. */
export function CaptureForm({ draft, onClose, onSaved }: { draft: Capture; onClose: () => void; onSaved: () => void }) {
  if (draft.kind === 'transaction') {
    const { title, amount, date, category, income } = draft;
    return <TransactionSheet open onClose={onClose} initial={{ title, amount, date, category, type: income ? 'income' : 'expense' }} onSaved={onSaved} />;
  }
  if (draft.kind === 'task') {
    return <TaskSheet open onClose={onClose} defaults={{ title: draft.title, due: draft.date, start_time: draft.start, end_time: draft.end }} onSaved={onSaved} />;
  }
  return <NoteSheet open onClose={onClose} initialTitle={draft.text} onSaved={onSaved} />;
}
