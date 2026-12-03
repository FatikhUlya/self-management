'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';
import { IconButton } from './IconButton';

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Parent route: shows a back button (on every screen size). */
  back?: string;
  /** The main action, top right. At most one primary button. */
  actions?: React.ReactNode;
  className?: string;
}

/** One per page: title, optional description, the page's main action. */
export function PageHeader({ title, description, back, actions, className }: PageHeaderProps) {
  const t = useT();
  return (
    <header className={cn('flex flex-wrap items-start gap-x-3 gap-y-3', className)}>
      {back && (
        <IconButton
          icon="arrowLeft"
          label={t('ui_back')}
          className="-ml-2 mt-0.5"
          href={back}
        />
      )}
      <div className="min-w-[8rem] flex-1">
        <h1 className="font-display text-h1 md:text-h1-lg text-fg [overflow-wrap:break-word] hyphens-auto">{title}</h1>
        {description && <p className="mt-1 text-sm text-fg-muted max-w-prose">{description}</p>}
      </div>
      {actions && <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2 pt-0.5">{actions}</div>}
    </header>
  );
}
