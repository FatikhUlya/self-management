'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { Sheet } from '@/components/ui/Sheet';
import { Icon } from '@/components/ui/Icon';
import { CaptureForm, QuickCapture } from '@/components/quick-add/QuickCapture';
import { QUICK_ADD, type QuickAddKind } from '@/components/quick-add/registry';
import type { Capture } from '@/lib/capture';

interface QuickAddApi {
  /** Opens the choice sheet. */
  openMenu: () => void;
  /** Opens one form directly (e.g. from an empty state). */
  open: (kind: QuickAddKind) => void;
  /** Hides the floating + until the returned function runs (a save bar takes its place). */
  hideFab: () => () => void;
  fabHidden: boolean;
}

const QuickAddContext = React.createContext<QuickAddApi>({ openMenu: () => {}, open: () => {}, hideFab: () => () => {}, fabHidden: false });

export function useQuickAdd() {
  return React.useContext(QuickAddContext);
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

/** Global quick add: the + button, the "N" shortcut, the choice sheet and the forms. */
export function QuickAddProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [active, setActive] = React.useState<QuickAddKind | null>(null);
  // The typed line stays until it is saved, so closing its form loses nothing.
  const [line, setLine] = React.useState('');
  const [draft, setDraft] = React.useState<Capture | null>(null);

  const open = React.useCallback(
    (kind: QuickAddKind) => {
      setMenuOpen(false);
      const entry = QUICK_ADD.find((e) => e.kind === kind);
      if (!entry) return;
      if (entry.form) setActive(kind);
      else if (entry.href) router.push(entry.href);
    },
    [router],
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setMenuOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [hiders, setHiders] = React.useState(0);
  const hideFab = React.useCallback(() => {
    setHiders((n) => n + 1);
    return () => setHiders((n) => n - 1);
  }, []);

  const api = React.useMemo(() => ({ openMenu: () => setMenuOpen(true), open, hideFab, fabHidden: hiders > 0 }), [open, hideFab, hiders]);
  const ActiveForm = QUICK_ADD.find((e) => e.kind === active)?.form;

  return (
    <QuickAddContext.Provider value={api}>
      {children}
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={t('qa_title')} size="sm" focusField={false}>
        <QuickCapture
          text={line}
          onText={setLine}
          onContinue={(d) => {
            setMenuOpen(false);
            setDraft(d);
          }}
        />
        <ul className="-mx-2 mt-3 space-y-1 border-t border-border pt-3">
          {QUICK_ADD.map((entry) => (
            <li key={entry.kind}>
              <button
                type="button"
                onClick={() => open(entry.kind)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2 min-h-14"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-fg shadow-sm">
                  <Icon name={entry.icon} size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block text-base font-medium text-fg">{t(entry.labelKey)}</span>
                  <span className="block text-sm text-fg-muted">{t(entry.hintKey)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
      {draft && <CaptureForm draft={draft} onClose={() => setDraft(null)} onSaved={() => setLine('')} />}
      {ActiveForm && <ActiveForm open onClose={() => setActive(null)} />}
    </QuickAddContext.Provider>
  );
}

/** Floating + on phones, above the bottom bar. From 768px the button sits in the side navigation. */
export function QuickAddFab() {
  const { t } = useI18n();
  const { openMenu, fabHidden } = useQuickAdd();
  if (fabHidden) return null;
  return (
    <button
      type="button"
      onClick={openMenu}
      aria-label={t('qa_title')}
      className="md:hidden fixed right-4 z-fab flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-fg shadow-lg active:scale-95 transition-transform duration-fast bottom-[calc(var(--bottom-nav-h)+24px+env(safe-area-inset-bottom))]"
    >
      <Icon name="plus" size={24} />
    </button>
  );
}
