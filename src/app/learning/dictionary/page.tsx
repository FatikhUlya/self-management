'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { LearningNav } from '@/components/learning/LearningNav';
import { WordSheet } from '@/components/learning/WordSheet';
import { Flashcards } from '@/components/learning/Flashcards';
import { useT } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { dictionaryStore, languageOf, exportWords, type Word } from '@/lib/data/tables/learning';

export default function DictionaryPage() {
  const t = useT();
  const toast = useToast();
  const words = useTable(dictionaryStore);
  const actions = useTableActions(dictionaryStore);
  const [language, setLanguage] = usePersistentState<string>('learning:dictionary:language', '');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Word | null | undefined>(undefined);
  const [practice, setPractice] = useState<Word[] | null>(null);

  const languages = useMemo(() => Array.from(new Set(words.items.map(languageOf))).sort(), [words.items]);
  const lang = languages.includes(language) ? language : '';
  const inLanguage = useMemo(() => words.items.filter((w) => !lang || languageOf(w) === lang), [words.items, lang]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inLanguage
      .filter((w) => !q || w.indonesian.toLowerCase().includes(q) || w.translation.toLowerCase().includes(q))
      .sort((a, b) => a.translation.localeCompare(b.translation));
  }, [inLanguage, query]);
  const groups = useMemo(() => {
    const map = new Map<string, Word[]>();
    for (const w of shown) map.set(languageOf(w), [...(map.get(languageOf(w)) ?? []), w]);
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [shown]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportWords(inLanguage));
      toast.success(t('ln_copied', { count: inLanguage.length }));
    } catch {
      toast.error(t('ln_copy_failed'));
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_learning')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing(null)}>{t('ln_add_word')}</Button>} />
      <LearningNav />

      {words.status === 'error' ? (
        <ErrorState description={words.error?.message} onRetry={() => void dictionaryStore.reload()} />
      ) : words.status !== 'ready' ? (
        <SkeletonList rows={6} label={t('ui_loading')} />
      ) : practice ? (
        <Flashcards words={practice} onExit={() => setPractice(null)} />
      ) : words.items.length === 0 ? (
        <EmptyState icon="globe" title={t('ln_words_empty')} description={t('ln_words_empty_hint')} action={{ label: t('ln_add_word'), onClick: () => setEditing(null), icon: 'plus' }} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <Select aria-label={t('ln_language')} value={lang} onChange={(e) => setLanguage(e.target.value)} options={[{ value: '', label: t('ln_all_languages') }, ...languages.map((l) => ({ value: l, label: l }))]} />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('ln_search_words')} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon="layout" disabled={inLanguage.length === 0} onClick={() => setPractice(inLanguage)}>{t('ln_practice', { count: inLanguage.length })}</Button>
            <Button variant="ghost" icon="fileText" onClick={() => void copy()}>{t('ln_copy_list')}</Button>
          </div>
          {shown.length === 0 ? (
            <EmptyState compact icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : (
            <div className="space-y-5">
              {groups.map(([language, list]) => (
                <ListSection key={language} title={language} meta={t('ln_words_n', { count: list.length })}>
                  <List label={language}>
                    {list.map((w) => (
                      <ListItem
                        key={w.id}
                        title={<span lang={language === 'English' ? 'en' : undefined}>{w.translation}</span>}
                        meta={[<span key="i">{w.indonesian}</span>]}
                        onClick={() => setEditing(w)}
                        actions={[
                          { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(w) },
                          { label: t('ln_swap'), icon: 'shuffle', onSelect: () => void actions.update(w.id, { indonesian: w.translation, translation: w.indonesian }) },
                          { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => actions.remove(w.id, t('ln_word_deleted', { word: w.translation })) },
                        ]}
                      />
                    ))}
                  </List>
                </ListSection>
              ))}
            </div>
          )}
        </>
      )}

      <WordSheet open={editing !== undefined} word={editing} onClose={() => setEditing(undefined)} />
    </div>
  );
}
