'use client';

// Debrief of one event: what happened, why, what changes.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { projectsStore } from '@/lib/data/tables/projects';
import { lessonsStore, lessonData, LESSON_FIELDS, LESSON_FIELD_LABEL, type Lesson, type LessonField } from '@/lib/data/tables/reviews';

interface LessonSheetProps {
  open: boolean;
  onClose: () => void;
  lesson?: Lesson | null;
}

type Texts = Record<LessonField | 'actions', string>;
const EMPTY: Texts = { happened: '', wentWell: '', wentWrong: '', rootCause: '', lesson: '', actions: '' };
const text = (v: unknown) => (Array.isArray(v) ? v.map(String).join('\n') : typeof v === 'string' ? v : '');

export function LessonSheet({ open, onClose, lesson }: LessonSheetProps) {
  const t = useT();
  const actions = useTableActions(lessonsStore);
  const projects = useTable(projectsStore);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayISO());
  const [project, setProject] = useState('');
  const [texts, setTexts] = useState<Texts>(EMPTY);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const d = lesson ? lessonData(lesson) : {};
    setTitle(lesson?.title ?? '');
    setDate(lesson ? lesson.date ?? '' : todayISO());
    setProject(typeof d.project === 'string' ? d.project : '');
    setTexts({
      happened: text(d.happened),
      wentWell: text(d.wentWell),
      wentWrong: text(d.wentWrong),
      rootCause: text(d.rootCause),
      lesson: text(d.lesson),
      actions: text(d.actions),
    });
    setTitleError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lesson?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError(t('ui_required'));
      return;
    }
    setSaving(true);
    // Keep anything else the old app stored in data (task links, …).
    const trimmed = Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, v.trim()]));
    const data = { ...(lesson ? lessonData(lesson) : {}), ...trimmed, project };
    const values = { title: title.trim(), date: date || null, data };
    const ok = lesson ? await actions.update(lesson.id, values) : Boolean(await actions.add({ ...values, kind: 'lesson' }));
    setSaving(false);
    if (ok) onClose();
  };

  const projectOptions = [
    { value: '', label: t('ls_no_project') },
    ...projects.items.map((p) => ({ value: p.id, label: p.name })),
  ];
  // A project that no longer exists stays selected, so saving does not drop the link.
  if (project && projects.status === 'ready' && !projects.items.some((p) => p.id === project)) {
    projectOptions.push({ value: project, label: t('ls_missing_project') });
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={lesson ? t('ls_edit') : t('ls_add')}
      onSubmit={submit}
      footer={
        <>
          {lesson && (
            <Button
              type="button"
              variant="ghost"
              icon="trash"
              className="mr-auto text-danger"
              onClick={() => {
                actions.remove(lesson.id, t('ls_deleted', { title: lesson.title ?? '' }));
                onClose();
              }}
            >
              {t('ui_delete')}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('ui_cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {t('ui_save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('ls_title')} required error={titleError}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('ls_title_placeholder')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('ui_date')}>
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
          <Field label={t('ls_project')} hint={t('ui_optional')}>
            <Select value={project} onChange={(e) => setProject(e.target.value)} options={projectOptions} />
          </Field>
        </div>
        {LESSON_FIELDS.map((k) => (
          <Field key={k} label={t(LESSON_FIELD_LABEL[k])}>
            <Textarea value={texts[k]} onChange={(e) => setTexts((x) => ({ ...x, [k]: e.target.value }))} rows={k === 'happened' || k === 'lesson' ? 3 : 2} />
          </Field>
        ))}
        <Field label={t('ls_actions')} hint={t('ls_actions_hint')}>
          <Textarea value={texts.actions} onChange={(e) => setTexts((x) => ({ ...x, actions: e.target.value }))} rows={3} />
        </Field>
      </div>
    </Sheet>
  );
}
