'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { DictionaryEntry } from '@/lib/hooks/useLifeOSState';
import { Surface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/lib/utils';

// DictionaryEntry: `indonesian` = Indonesian word, `translation` = foreign word.
type Direction = 'foreign-to-indo' | 'indo-to-foreign';

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function FlashcardGame({ entries }: { entries: DictionaryEntry[] }) {
  const [direction, setDirection] = useState<Direction>('foreign-to-indo');
  const [queue, setQueue] = useState<DictionaryEntry[]>(() => shuffle(entries));
  const [flipped, setFlipped] = useState(false);
  const [missed, setMissed] = useState<Set<string>>(new Set()); // ids answered "belum hafal" at least once
  const [knownFirstTry, setKnownFirstTry] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [deckSize, setDeckSize] = useState(entries.length);

  const start = useCallback((deck: DictionaryEntry[]) => {
    setQueue(shuffle(deck));
    setDeckSize(deck.length);
    setFlipped(false);
    setMissed(new Set());
    setKnownFirstTry(0);
    setStreak(0);
    setBestStreak(0);
  }, []);

  const current = queue[0];
  const done = deckSize - queue.length;
  const finished = deckSize > 0 && queue.length === 0;

  const answer = useCallback(
    (known: boolean) => {
      if (!current || !flipped) return;
      if (known) {
        if (!missed.has(current.id)) setKnownFirstTry((n) => n + 1);
        setStreak((s) => {
          const next = s + 1;
          setBestStreak((b) => Math.max(b, next));
          return next;
        });
        setQueue((q) => q.slice(1));
      } else {
        setMissed((m) => new Set(m).add(current.id));
        setStreak(0);
        // Put the card back later in the deck so it comes around again.
        setQueue((q) => {
          const rest = q.slice(1);
          const pos = Math.min(rest.length, 2 + Math.floor(Math.random() * 3));
          return [...rest.slice(0, pos), q[0], ...rest.slice(pos)];
        });
      }
      setFlipped(false);
    },
    [current, flipped, missed]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.key === ' ' || e.key === 'Enter') && tag !== 'BUTTON') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowLeft' || e.key === '1') {
        answer(false);
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        answer(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer]);

  const front = current
    ? direction === 'foreign-to-indo'
      ? current.translation
      : current.indonesian
    : '';
  const back = current
    ? direction === 'foreign-to-indo'
      ? current.indonesian
      : current.translation
    : '';
  const frontLabel = direction === 'foreign-to-indo' ? current?.language ?? 'Asing' : 'Indonesia';
  const backLabel = direction === 'foreign-to-indo' ? 'Indonesia' : current?.language ?? 'Asing';

  if (finished) {
    const accuracy = Math.round((knownFirstTry / deckSize) * 100);
    const missedEntries = entries.filter((e) => missed.has(e.id));
    return (
      <Surface className="p-8 max-w-xl mx-auto text-center space-y-5">
        <Icon name="trophy" size={36} className="mx-auto text-amber-500" />
        <div>
          <h3 className="text-lg font-medium text-foreground">Sesi selesai!</h3>
          <p className="text-xs text-muted-foreground mt-1">
            {deckSize} kartu dihafal • langsung benar {knownFirstTry} ({accuracy}%) • streak terbaik {bestStreak}
          </p>
        </div>
        {missedEntries.length > 0 && (
          <div className="text-left space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Perlu diulang:</p>
            <div className="flex flex-wrap gap-1.5">
              {missedEntries.map((e) => (
                <Badge key={e.id} tone="blue" className="text-xs">
                  {e.translation} = {e.indonesian}
                </Badge>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="primary" size="sm" icon="shuffle" onClick={() => start(entries)}>
            Main lagi
          </Button>
          {missedEntries.length > 0 && (
            <Button variant="outline" size="sm" icon="target" onClick={() => start(missedEntries)}>
              Latih yang salah ({missedEntries.length})
            </Button>
          )}
        </div>
      </Surface>
    );
  }

  if (!current) return null;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-border bg-card p-0.5 text-xs" role="group" aria-label="Arah kartu">
          {(
            [
              ['foreign-to-indo', 'Asing → Indo'],
              ['indo-to-foreign', 'Indo → Asing'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={direction === value}
              onClick={() => {
                setDirection(value);
                setFlipped(false);
              }}
              className={cn(
                'px-3 py-1.5 rounded-full transition-colors',
                direction === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
          <span className="flex items-center gap-1">
            <Icon name="zap" size={13} className={streak > 0 ? 'text-amber-500' : ''} />
            {streak}
          </span>
          <Button variant="ghost" size="sm" icon="shuffle" onClick={() => start(entries)} className="text-xs">
            Acak ulang
          </Button>
        </div>
      </div>

      <ProgressBar value={done} max={deckSize} label="Progres" detail={`${done} / ${deckSize} hafal`} />

      {/* Card */}
      <div className="[perspective:1200px]">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? `Jawaban: ${back}` : `Soal: ${front}. Klik untuk melihat jawaban`}
          className={cn(
            'relative w-full h-64 transition-transform duration-500 [transform-style:preserve-3d] select-none focus-visible:outline-none',
            flipped && '[transform:rotateY(180deg)]'
          )}
        >
          <Surface className="absolute inset-0 p-6 flex flex-col items-center justify-between text-center [backface-visibility:hidden] hover:border-blue-500/50 transition-colors">
            <Badge tone="blue" className="text-xs">{frontLabel}</Badge>
            <strong className="text-2xl font-medium text-foreground break-words">{front}</strong>
            <span className="text-xs text-muted-foreground">Klik / Spasi untuk membalik</span>
          </Surface>
          <Surface className="absolute inset-0 p-6 flex flex-col items-center justify-between text-center [backface-visibility:hidden] [transform:rotateY(180deg)] border-blue-500/40">
            <Badge tone="blue" className="text-xs">{backLabel}</Badge>
            <strong className="text-2xl font-medium text-foreground break-words">{back}</strong>
            <span className="text-xs text-muted-foreground">{front}</span>
          </Surface>
        </button>
      </div>

      {/* Answer buttons */}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" icon="x" disabled={!flipped} onClick={() => answer(false)}>
          Belum hafal <span className="text-muted-foreground text-xs hidden md:inline">(←)</span>
        </Button>
        <Button variant="primary" icon="check" disabled={!flipped} onClick={() => answer(true)}>
          Hafal <span className="opacity-70 text-xs hidden md:inline">(→)</span>
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Tebak dulu dalam hati, balik kartunya, lalu nilai dirimu sendiri. Kartu yang belum hafal akan muncul lagi.
      </p>
    </div>
  );
}
