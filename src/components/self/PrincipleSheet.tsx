'use client';

// A personal principle: the rule itself, its section and why it matters.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { Checkbox } from '@/components/ui/Checkbox';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { principlesStore, principleText, isActivePrinciple, DEFAULT_SECTIONS, type Principle } from '@/lib/data/tables/principles';

export function PrincipleSheet({ open, onClose, principle, sections, section: initialSection, nextOrder }: {
  open: boolean;
  onClose: () => void;
  principle?: Principle | null;
  /** Sections already in use, offered as suggestions. */
  sections: string[];
  section?: string;
  /** order_index for a new principle (the end of the list). */
  nextOrder: number;
}) {
  const t = useT();
  const toast = useToast();
  const [text, setText] = useState('');
  const [section, setSection] = useState('');
  const [reason, setReason] = useState('');
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setText(principle ? principleText(principle) : '');
    setSection(principle ? (principle.section ?? '') : initialSection ?? '');
    setReason(principle?.description ?? '');
    setActive(principle ? isActivePrinciple(principle) : true);
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, principle?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    try {
      const values = { rule_text: value, section: section.trim() || null, description: reason.trim() || null, is_active: active };
      if (principle) {
        // Old rows may show `title` instead of the text; keep both in step.
        await principlesStore.update(principle.id, { ...values, ...(principle.title ? { title: value } : {}) });
      } else {
        await principlesStore.add({ ...values, order_index: nextOrder });
      }
      toast.success(t('sf_principle_saved'));
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const suggestions = Array.from(new Set([...sections, ...DEFAULT_SECTIONS])).filter((s) => s !== 'General');

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={principle ? t('sf_edit_principle') : t('sf_add_principle')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('sf_principle')} required error={error}>
          <Textarea value={text} onChange={(e) => { setText(e.target.value); setError(''); }} rows={3} placeholder={t('sf_principle_placeholder')} autoFocus={!principle} />
        </Field>
        <Field label={t('sf_section')} hint={t('sf_section_hint')}>
          <Input value={section} onChange={(e) => setSection(e.target.value)} list="principle-sections" />
        </Field>
        <datalist id="principle-sections">
          {suggestions.map((s) => <option key={s} value={s} />)}
        </datalist>
        <Field label={t('sf_principle_reason')}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
        </Field>
        <Checkbox checked={active} onCheckedChange={setActive} label={t('sf_principle_active')} description={t('sf_principle_active_hint')} />
      </div>
    </Sheet>
  );
}
