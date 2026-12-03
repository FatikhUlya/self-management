'use client';

// One dictionary entry: the Indonesian word and its translation.
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { dictionaryStore, languageOf, sameWord, LANGUAGES, type Word } from '@/lib/data/tables/learning';

export function WordSheet({ open, onClose, word }: { open: boolean; onClose: () => void; word?: Word | null }) {
  const t = useT();
  const toast = useToast();
  const words = useTable(dictionaryStore);
  const actions = useTableActions(dictionaryStore);
  const [lastLanguage, setLastLanguage] = usePersistentState<string>('learning:language', 'English');
  const first = useRef<HTMLInputElement>(null);
  const [indonesian, setIndonesian] = useState('');
  const [translation, setTranslation] = useState('');
  const [language, setLanguage] = useState('English');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(0);

  useEffect(() => {
    if (!open) return;
    setIndonesian(word?.indonesian ?? '');
    setTranslation(word?.translation ?? '');
    setLanguage(word ? languageOf(word) : lastLanguage);
    setErrors({});
    setAdded(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, word?.id]);

  const used = Array.from(new Set([...LANGUAGES, ...words.items.map(languageOf)]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!indonesian.trim()) err.indonesian = t('ui_required');
    if (!translation.trim()) err.translation = t('ui_required');
    if (!language.trim()) err.language = t('ui_required');
    const values = { indonesian: indonesian.trim(), translation: translation.trim(), language: language.trim() };
    if (!err.indonesian && !err.translation && words.items.some((w) => w.id !== word?.id && sameWord(w, values))) err.translation = t('ln_word_exists');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    const ok = word ? await actions.update(word.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (!ok) return;
    setLastLanguage(values.language);
    if (word) {
      onClose();
      return;
    }
    // Stay open for the next word.
    toast.success(t('ln_word_saved', { word: values.translation }));
    setIndonesian('');
    setTranslation('');
    setAdded((n) => n + 1);
    first.current?.focus();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={word ? t('ln_edit_word') : t('ln_add_word')}
      description={!word && added ? t('ln_words_added', { count: added }) : undefined}
      onSubmit={submit}
      size="sm"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{word || !added ? t('ui_cancel') : t('ui_close')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('ln_language')} required error={errors.language}>
          <Input value={language} onChange={(e) => setLanguage(e.target.value)} list="word-languages" autoCapitalize="words" />
        </Field>
        <datalist id="word-languages">
          {used.map((l) => <option key={l} value={l} />)}
        </datalist>
        <Field label={t('ln_indonesian')} required error={errors.indonesian}>
          <Input ref={first} value={indonesian} onChange={(e) => setIndonesian(e.target.value)} autoFocus autoCapitalize="none" />
        </Field>
        <Field label={t('ln_translation_in', { language: language || '…' })} required error={errors.translation}>
          <Input value={translation} onChange={(e) => setTranslation(e.target.value)} autoCapitalize="none" lang={language === 'English' ? 'en' : undefined} />
        </Field>
      </div>
    </Sheet>
  );
}
