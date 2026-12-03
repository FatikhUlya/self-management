'use client';

// A workout program: a name and its exercises, one per line, in order.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { saveProgram, type Program } from '@/lib/data/tables/health';

interface ProgramSheetProps {
  open: boolean;
  onClose: () => void;
  /** Null: a new program. */
  program: Program | null;
  /** Names already used, to keep them unique. */
  names: string[];
}

export function ProgramSheet({ open, onClose, program, names }: ProgramSheetProps) {
  const t = useT();
  const toast = useToast();
  const [name, setName] = useState('');
  const [list, setList] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(program?.name ?? '');
    setList(program?.exercises.join('\n') ?? '');
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, program?.id, program?.name]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const exercises = list.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
    const err: Record<string, string> = {};
    if (!name.trim()) err.name = t('ui_required');
    else if (names.some((n) => n.trim().toLowerCase() === name.trim().toLowerCase() && n !== program?.name)) err.name = t('hl_program_exists');
    if (exercises.length === 0) err.list = t('hl_program_need_exercise');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    try {
      await saveProgram(program?.id ?? null, name.trim(), exercises, program && !program.id ? program.name : undefined);
      toast.success(t('hl_program_saved'));
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={program ? t('hl_edit_program') : t('hl_add_program')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('hl_program_name')} required error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('hl_program_name_placeholder')} autoFocus />
        </Field>
        <Field label={t('hl_program_exercises')} required hint={t('hl_program_exercises_hint')} error={errors.list}>
          <Textarea value={list} onChange={(e) => setList(e.target.value)} rows={8} />
        </Field>
      </div>
    </Sheet>
  );
}
