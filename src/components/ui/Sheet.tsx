'use client';

import * as React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';
import { IconButton } from './IconButton';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  /** Actions row, pinned to the bottom: put the primary action last (right). */
  footer?: React.ReactNode;
  /** When set, body and footer are one <form>: Enter submits. */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
  size?: 'sm' | 'md' | 'lg';
  /** Set to false when the first field is optional: on touch screens it would raise the keyboard over the rest. */
  focusField?: boolean;
}

const WIDTH = { sm: 'md:max-w-md', md: 'md:max-w-xl', lg: 'md:max-w-3xl' };

/**
 * The one overlay for add, edit and detail views: a bottom sheet on phones,
 * a centered dialog from 768px. Focus is trapped, Esc and the backdrop close it.
 */
export function Sheet({ open, onClose, title, description, children, footer, onSubmit, size = 'md', focusField = true }: SheetProps) {
  const t = useT();
  const body = (
    <>
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-6 py-4">{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 md:px-6 py-3 pb-safe">
          {footer}
        </div>
      )}
    </>
  );
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-overlay bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed z-overlay flex flex-col bg-surface text-fg shadow-lg outline-none',
            // phone: bottom sheet
            'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-xl',
            'data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom duration-slow',
            // tablet and up: centered dialog
            'md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[calc(100vw-2rem)] md:max-h-[85dvh] md:rounded-xl',
            'md:data-[state=open]:slide-in-from-bottom-0 md:data-[state=open]:zoom-in-95 md:data-[state=closed]:zoom-out-95 md:duration-base',
            WIDTH[size],
          )}
          onOpenAutoFocus={(e) => {
            // Focus the first field instead of the close button.
            if (!focusField && window.matchMedia('(pointer: coarse)').matches) return;
            const first = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('input:not([type=hidden]),textarea,select');
            if (first) {
              e.preventDefault();
              first.focus({ preventScroll: true });
            }
          }}
        >
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-border md:hidden" aria-hidden="true" />
          <div className="flex items-start gap-3 px-4 md:px-6 pt-3 md:pt-5 pb-1">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-title text-fg">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-sm text-fg-muted">{description}</Dialog.Description>}
            </div>
            <Dialog.Close asChild>
              <IconButton icon="x" label={t('ui_close')} className="-mr-2 -mt-1" />
            </Dialog.Close>
          </div>
          {onSubmit ? (
            <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
              {body}
            </form>
          ) : (
            body
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
