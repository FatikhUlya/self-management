'use client';

// Global search: Ctrl/Cmd+K anywhere, the search icon on phones and in the
// side navigation. Everything is searched on this device.
import * as React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { formatDate } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { useI18n } from '@/lib/i18n/context';
import { excerpt, searchHref, searchIn, SEARCH_KIND, SEARCH_KINDS, SEARCH_SOURCES, type SearchEntry, type SearchKind } from '@/lib/search';

const OpenResult = dynamic(() => import('./OpenResult'), { ssr: false });
/** Results shown per group before "Show all". */
const PER_KIND = 4;
const MIN_LENGTH = 2;

const SearchContext = React.createContext<() => void>(() => {});
export const useSearch = () => React.useContext(SearchContext);

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [picked, setPicked] = React.useState<SearchEntry | null>(null);
  const show = React.useCallback(() => setOpen(true), []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      // A form that is open keeps what was typed in it.
      if (!document.querySelector('[role="dialog"]')) setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pick = (entry: SearchEntry) => {
    setOpen(false);
    const href = searchHref(entry);
    if (href) router.push(href);
    else setPicked(entry);
  };

  return (
    <SearchContext.Provider value={show}>
      {children}
      <Sheet open={open} onClose={() => setOpen(false)} title={t('ui_search')}>
        <SearchPanel onPick={pick} />
      </Sheet>
      {picked && <OpenResult entry={picked} onClose={() => setPicked(null)} />}
    </SearchContext.Provider>
  );
}

/** The magnifier that opens search. */
export function SearchButton({ className }: { className?: string }) {
  const { t } = useI18n();
  const show = useSearch();
  return <IconButton icon="search" label={t('se_open')} aria-keyshortcuts="Control+K Meta+K" className={className} onClick={show} />;
}

/** Every searchable item, and whether some tables are still loading or failed. */
function useEntries() {
  const [, refresh] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const stop = SEARCH_SOURCES.map((s) => s.store.subscribe(refresh));
    SEARCH_SOURCES.forEach((s) => void s.store.load());
    refresh();
    return () => stop.forEach((fn) => fn());
  }, []);
  // One list per table, made again only when that table changes.
  const cache = React.useRef(new Map<number, { items: unknown; entries: SearchEntry[] }>());
  const states = SEARCH_SOURCES.map((s) => s.store.getSnapshot());
  const entries = SEARCH_SOURCES.map((s, i) => {
    const { items } = states[i];
    const known = cache.current.get(i);
    if (known?.items === items) return known.entries;
    const made = (items as { id: string }[]).map((row) => ({ kind: s.kind, id: row.id, ...s.entry(row as never) }));
    cache.current.set(i, { items, entries: made });
    return made;
  });
  return {
    entries,
    loading: states.some((s) => s.status === 'idle' || s.status === 'loading'),
    failed: SEARCH_SOURCES.filter((_, i) => states[i].status === 'error'),
  };
}

function SearchPanel({ onPick }: { onPick: (entry: SearchEntry) => void }) {
  const { t, locale } = useI18n();
  const { entries, loading, failed } = useEntries();
  const [query, setQuery] = React.useState('');
  const [all, setAll] = React.useState<SearchKind[]>([]);
  const panel = React.useRef<HTMLDivElement>(null);
  const deferred = React.useDeferredValue(query.trim());
  const active = deferred.length >= MIN_LENGTH;

  const groups = active
    ? SEARCH_KINDS.map((kind) => ({
        kind,
        hits: searchIn(entries.filter((_, i) => SEARCH_SOURCES[i].kind === kind).flat(), deferred),
      })).filter((g) => g.hits.length > 0)
    : [];
  const count = groups.reduce((n, g) => n + g.hits.length, 0);

  const results = () => Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[data-result]') ?? []);
  // Arrow keys move between the field and the results; Enter opens.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const list = results();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = at + (e.key === 'ArrowDown' ? 1 : -1);
    if (at < 0 && e.key === 'ArrowUp') return;
    e.preventDefault();
    if (next < 0) panel.current?.querySelector('input')?.focus();
    else list[next]?.focus();
  };

  return (
    <div ref={panel} onKeyDown={onKeyDown} className="min-h-[50dvh] space-y-4 md:min-h-[24rem]">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          results()[0]?.click();
        }}
      >
        <Input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAll([]);
          }}
          placeholder={t('se_placeholder')}
          aria-label={t('se_open')}
          enterKeyHint="search"
          autoComplete="off"
        />
      </form>

      <p role="status" className="text-sm text-fg-muted">
        {!active ? t('se_hint') : loading ? t('ui_loading') : count === 0 ? (failed.length > 0 ? '' : t('ui_no_results')) : t('se_count', { count })}
      </p>
      {failed.length > 0 && (
        <ErrorState description={t('se_failed')} onRetry={() => failed.forEach((s) => void s.store.reload())} />
      )}

      {groups.map(({ kind, hits }) => {
        const label = t(SEARCH_KIND[kind].label);
        const shown = all.includes(kind) ? hits : hits.slice(0, PER_KIND);
        return (
          <section key={kind} aria-label={label}>
            <h3 className="mb-1 flex items-center gap-2 text-sm font-medium text-fg-muted">
              <Icon name={SEARCH_KIND[kind].icon} size={16} />
              {label}
              <span className="tabular-nums">{hits.length}</span>
            </h3>
            <ul className="divide-y divide-border rounded-md border border-border">
              {shown.map((e) => {
                const part = excerpt(e.text, deferred);
                const date = e.date ? formatDate(e.date, locale, 'medium') : '';
                const meta = [e.title ? date : '', e.amount === undefined ? '' : formatMoney(e.amount, locale), part].filter(Boolean).join(' · ');
                return (
                  <li key={e.id}>
                    <button type="button" data-result="" onClick={() => onPick(e)} className="block min-h-11 w-full rounded-md px-3 py-2 text-left hover:bg-surface-2">
                      <span className="block truncate text-base text-fg">{e.title || date || t('ln_untitled')}</span>
                      {meta && <span className="block truncate text-sm text-fg-muted">{meta}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {shown.length < hits.length && (
              <Button size="sm" variant="ghost" className="mt-1" onClick={() => setAll((a) => [...a, kind])}>
                {t('se_show_all', { count: hits.length, kind: label })}
              </Button>
            )}
          </section>
        );
      })}
    </div>
  );
}
