'use client';

import * as React from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { useT } from '@/lib/i18n/context';

export interface MenuAction {
  label: string;
  icon?: string;
  onSelect: () => void;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}

export interface MenuProps {
  actions: MenuAction[];
  /** Accessible name of the trigger. Defaults to "More actions". */
  label?: string;
  align?: 'start' | 'end';
}

/** The ⋯ menu on a row or card: Edit, Delete and other actions. */
export function Menu({ actions, label, align = 'end' }: MenuProps) {
  const t = useT();
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <IconButton icon="moreHorizontal" label={label ?? t('ui_more_actions')} size="sm" onClick={(e) => e.stopPropagation()} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={4}
          onClick={(e) => e.stopPropagation()}
          className="z-overlay min-w-[176px] rounded-md border border-border bg-surface p-1 shadow-md data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          {actions.map((a) => (
            <DropdownMenu.Item
              key={a.label}
              disabled={a.disabled}
              onSelect={a.onSelect}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-sm px-3 h-10 text-sm outline-none select-none coarse:min-h-11',
                'data-[highlighted]:bg-surface-2 data-[disabled]:opacity-50 data-[disabled]:pointer-events-none',
                a.tone === 'danger' ? 'text-danger' : 'text-fg',
              )}
            >
              {a.icon && <Icon name={a.icon} size={16} />}
              {a.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
