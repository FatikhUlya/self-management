'use client';

// Practice the dictionary: guess, show the answer, mark known or not yet.
// Cards not known come back a few cards later.
import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useT } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { languageOf, type Word } from '@/lib/data/tables/learning';

type Direction = 'foreign' | 'indonesian';
const DIRECTIONS: Direction[] = ['foreign', 'indonesian'];

function shuffle<T>(items: T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function Flashcards({ words, onExit }: { words: Word[]; onExit: () => void }) {
  const t = useT();
  const [direction, setDirection] = usePersistentState<Direction>('learning:flash-direction', 'foreign', DIRECTIONS);
  const [deck, setDeck] = useState<Word[]>(words);
  const [queue, setQueue] = useState<Word[]>(() => shuffle(words));
  const [shown, setShown] = useState(false);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [firstTry, setFirstTry] = useState(0);

  const start = useCallback((list: Word[]) => {
    setDeck(list);
    setQueue(shuffle(list));
    setShown(false);
    setMissed(new Set());
    setFirstTry(0);
  }, []);

  const current = queue[0];
  const done = deck.length - queue.length;
  const finished = deck.length > 0 && queue.length === 0;

  const answer = useCallback(
    (known: boolean) => {
      if (!current || !shown) return;
      if (known) {
        if (!missed.has(current.id)) setFirstTry((n) => n + 1);
        setQueue((q) => q.slice(1));
      } else {
        setMissed((m) => new Set(m).add(current.id));
        setQueue((q) => {
          const rest = q.slice(1);
          const at = Math.min(rest.length, 2 + Math.floor(Math.random() * 3));
          return [...rest.slice(0, at), q[0], ...rest.slice(at)];
        });
      }
      setShown(false);
    },
    [current, shown, missed],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setShown(true);
      } else if (e.key === 'ArrowLeft') answer(false);
      else if (e.key === 'ArrowRight') answer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer]);

  if (finished) {
    const again = deck.filter((w) => missed.has(w.id));
    return (
      <Card className="mx-auto max-w-xl space-y-4 text-center">
        <Icon name="trophy" size={32} className="mx-auto text-warning" />
        <div>
          <h2 className="text-title-sm text-fg">{t('ln_flash_done')}</h2>
          <p className="mt-1 text-sm text-fg-muted">{t('ln_flash_result', { total: deck.length, first: firstTry, pct: Math.round((firstTry / deck.length) * 100) })}</p>
        </div>
        {again.length > 0 && (
          <div className="space-y-1.5 text-left">
            <p className="text-sm font-medium text-fg">{t('ln_flash_repeat')}</p>
            <div className="flex flex-wrap gap-1.5">
              {again.map((w) => <Badge key={w.id}>{w.translation} = {w.indonesian}</Badge>)}
            </div>
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="primary" icon="shuffle" onClick={() => start(words)}>{t('ln_flash_again')}</Button>
          {again.length > 0 && <Button variant="secondary" icon="target" onClick={() => start(again)}>{t('ln_flash_missed', { count: again.length })}</Button>}
          <Button variant="ghost" onClick={onExit}>{t('ln_flash_exit')}</Button>
        </div>
      </Card>
    );
  }
  if (!current) return null;

  const foreignFirst = direction === 'foreign';
  const front = foreignFirst ? current.translation : current.indonesian;
  const back = foreignFirst ? current.indonesian : current.translation;
  const frontLang = foreignFirst ? languageOf(current) : t('ln_indonesian_short');
  const backLang = foreignFirst ? t('ln_indonesian_short') : languageOf(current);

  return (
    <section aria-label={t('ln_flashcards')} className="mx-auto max-w-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          label={t('ln_flash_direction')}
          value={direction}
          onChange={(d) => { setDirection(d); setShown(false); }}
          options={[{ value: 'foreign', label: t('ln_flash_foreign_first') }, { value: 'indonesian', label: t('ln_flash_indonesian_first') }]}
        />
        <Button variant="ghost" size="sm" onClick={onExit}>{t('ln_flash_exit')}</Button>
      </div>
      <ProgressBar value={done} max={deck.length} label={t('ln_flash_progress')} detail={t('ln_flash_known', { done, total: deck.length })} />

      <Card className="flex min-h-56 flex-col items-center justify-between gap-4 text-center">
        <Badge>{frontLang}</Badge>
        <p className="break-words text-h1 text-fg" lang={foreignFirst && languageOf(current) === 'English' ? 'en' : undefined}>{front}</p>
        <div aria-live="polite" className="min-h-14">
          {shown ? (
            <div className="space-y-1">
              <p className="text-caption text-fg-muted">{backLang}</p>
              <p className="break-words text-title text-primary-text">{back}</p>
            </div>
          ) : (
            <Button variant="secondary" icon="eye" onClick={() => setShown(true)}>{t('ln_flash_show')}</Button>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" icon="x" disabled={!shown} onClick={() => answer(false)}>{t('ln_flash_not_yet')}</Button>
        <Button variant="primary" icon="check" disabled={!shown} onClick={() => answer(true)}>{t('ln_flash_known_btn')}</Button>
      </div>
      <p className="text-center text-caption text-fg-muted">{t('ln_flash_hint')}</p>
    </section>
  );
}
