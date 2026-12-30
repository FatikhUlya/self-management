'use client';

import * as React from 'react';
import { useQuickAdd } from '@/components/layout/QuickAdd';
import { useT } from '@/lib/i18n/context';
import { Button } from './Button';

/** Put on the <form>: a focused field stops above the bar when the browser scrolls to it. */
export const saveBarForm = '[&_input]:scroll-mb-40 [&_textarea]:scroll-mb-40';

const isTextField = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['radio', 'checkbox', 'button', 'submit'].includes(el.type));

export interface SaveBarProps {
  /** There is something to save. Without changes the bar is not there. */
  dirty: boolean;
  saving: boolean;
}

/** Last child of a long <form>: Save stays in reach while there are changes, and only then. */
export function SaveBar({ dirty, saving }: SaveBarProps) {
  return dirty || saving ? <Bar saving={saving} /> : null;
}

function Bar({ saving }: { saving: boolean }) {
  const t = useT();
  const ref = React.useRef<HTMLDivElement>(null);
  const { hideFab } = useQuickAdd();
  React.useEffect(() => hideFab(), [hideFab]);

  // Keep the field being typed in clear of the bar, also when the bar has just appeared.
  React.useEffect(() => {
    const bar = ref.current;
    const form = bar?.closest('form');
    if (!bar || !form) return;
    const clear = () => {
      const field = document.activeElement;
      if (!isTextField(field) || !form.contains(field)) return;
      const hidden = field.getBoundingClientRect().bottom + 12 - bar.getBoundingClientRect().top;
      if (hidden > 0) window.scrollBy({ top: hidden });
    };
    clear();
    form.addEventListener('focusin', clear);
    return () => form.removeEventListener('focusin', clear);
  }, []);

  return (
    <div
      ref={ref}
      className="sticky bottom-[calc(var(--bottom-nav-h)+12px+env(safe-area-inset-bottom))] z-10 flex items-center justify-end gap-3 rounded-lg border border-border bg-surface/95 p-3 shadow-md md:bottom-4"
    >
      <span role="status" className="mr-auto text-sm text-fg-muted">{t('jr_unsaved')}</span>
      <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
    </div>
  );
}
