'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';
import { Button } from './Button';
import { Icon } from './Icon';

export interface EmptyStateProps {
  /** Icon name, or a node (old pages). */
  icon?: string | React.ReactNode;
  title?: string;
  /** What this place is for and how to start. */
  description?: string;
  /** @deprecated use description */
  message?: string;
  action?: { label: string; onClick?: () => void; href?: string; icon?: string };
  /** Smaller, for a card or a list section. */
  compact?: boolean;
  className?: string;
}

/** Shown when a list has nothing yet. Every list has one. */
export function EmptyState({ icon = 'inbox', title, description, message, action, compact, className }: EmptyStateProps) {
  const t = useT();
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'py-6 px-4' : 'py-12 px-6 rounded-xl border border-dashed border-border-strong/40',
        className,
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-lg border border-border bg-surface text-fg shadow-sm',
          compact ? 'mb-2 h-10 w-10' : 'mb-3 h-12 w-12',
        )}
      >
        {typeof icon === 'string' ? <Icon name={icon} size={compact ? 20 : 24} /> : icon}
      </div>
      {title && <p className="text-title-sm text-fg">{title}</p>}
      <p className={cn('max-w-sm text-sm text-fg-muted', title && 'mt-1')}>{description ?? message ?? t('no_data')}</p>
      {action && (
        <Button
          className="mt-4"
          variant="primary"
          size={compact ? 'sm' : 'md'}
          icon={action.icon ?? 'plus'}
          onClick={action.onClick}
          href={action.href}
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
