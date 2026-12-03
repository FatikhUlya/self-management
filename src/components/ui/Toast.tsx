'use client';

import * as React from 'react';
import { AnimatePresence, m } from 'motion/react';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

type Tone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  tone: Tone;
  message: string;
  action?: { label: string; onClick: () => void };
  duration: number;
}

interface UndoableOptions {
  /** Runs when the user presses Undo: put the item back. */
  onUndo: () => void;
  /** Runs when the toast expires (or the page is hidden): do the real delete. */
  onCommit: () => void | Promise<void>;
}

export interface ToastApi {
  success: (message: string) => void;
  info: (message: string) => void;
  /** With retry, the toast shows "Try again". */
  error: (message: string, retry?: () => void) => void;
  /**
   * Delete with undo: the item is already hidden by the caller; the real
   * delete runs after the toast closes unless the user presses Undo.
   */
  undoable: (message: string, options: UndoableOptions) => void;
}

const ToastContext = React.createContext<ToastApi | null>(null);

const UNDO_MS = 6000;
const DEFAULT_MS = 4000;
const ERROR_MS = 8000;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const t = useT();
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const nextId = React.useRef(1);
  const timers = React.useRef(new Map<number, ReturnType<typeof setTimeout>>());
  // Deletes waiting for their undo window to pass.
  const pending = React.useRef(new Map<number, UndoableOptions>());

  const remove = React.useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setItems((list) => list.filter((x) => x.id !== id));
  }, []);

  const commit = React.useCallback(
    (id: number) => {
      const p = pending.current.get(id);
      pending.current.delete(id);
      remove(id);
      if (p) void p.onCommit();
    },
    [remove],
  );

  const push = React.useCallback(
    (item: Omit<ToastItem, 'id'>, onExpire?: (id: number) => void) => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-2), { ...item, id }]);
      timers.current.set(
        id,
        setTimeout(() => (onExpire ? onExpire(id) : remove(id)), item.duration),
      );
      return id;
    },
    [remove],
  );

  // Commit every waiting delete when the page is hidden or closed.
  React.useEffect(() => {
    const flush = () => {
      Array.from(pending.current.keys()).forEach(commit);
    };
    const onVisibility = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [commit]);

  const api = React.useMemo<ToastApi>(
    () => ({
      success: (message) => push({ tone: 'success', message, duration: DEFAULT_MS }),
      info: (message) => push({ tone: 'info', message, duration: DEFAULT_MS }),
      error: (message, retry) => {
        let id = 0;
        id = push({
          tone: 'error',
          message,
          duration: ERROR_MS,
          action: retry
            ? {
                label: t('ui_retry'),
                onClick: () => {
                  remove(id);
                  retry();
                },
              }
            : undefined,
        });
      },
      undoable: (message, options) => {
        let id = 0;
        id = push(
          {
            tone: 'info',
            message,
            duration: UNDO_MS,
            action: {
              label: t('ui_undo'),
              onClick: () => {
                pending.current.delete(id);
                remove(id);
                options.onUndo();
              },
            },
          },
          commit,
        );
        pending.current.set(id, options);
      },
    }),
    [push, remove, commit, t],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className={cn(
          'pointer-events-none fixed z-toast flex flex-col items-center gap-2 px-4',
          'inset-x-0 bottom-[calc(var(--bottom-nav-h)+88px+env(safe-area-inset-bottom))]',
          'md:inset-x-auto md:right-6 md:bottom-6 md:items-end',
        )}
      >
        <AnimatePresence initial={false}>
        {items.map((item) => (
          <m.div
            key={item.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96, transition: { duration: 0.15 } }}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl bg-ink px-4 py-2 text-ink-fg shadow-lg"
          >
            <Icon
              name={item.tone === 'error' ? 'alertCircle' : item.tone === 'success' ? 'checkCircle' : 'info'}
              size={18}
              className={cn('shrink-0', item.tone === 'error' ? 'text-danger-soft' : 'text-accent')}
            />
            <p className="min-w-0 flex-1 py-1 text-sm">{item.message}</p>
            {item.action && (
              <button
                type="button"
                onClick={item.action.onClick}
                className="shrink-0 rounded-sm px-2 h-9 text-sm font-medium text-accent underline-offset-2 hover:underline coarse:min-h-11"
              >
                {item.action.label}
              </button>
            )}
            <IconButton
              icon="x"
              label={t('ui_dismiss')}
              size="sm"
              className="text-ink-muted hover:text-ink-fg hover:bg-ink-fg/10 -mr-2"
              onClick={() => (pending.current.has(item.id) ? commit(item.id) : remove(item.id))}
            />
          </m.div>
        ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
