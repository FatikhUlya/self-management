'use client';

import type { ReactNode } from 'react';
import { Sheet } from './Sheet';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

/** @deprecated Old pages only. Use <Sheet>. Removed when the last old page is rebuilt. */
export function Modal({ isOpen, onClose, title, subtitle, children, size = 'md' }: ModalProps) {
  return (
    <Sheet open={isOpen} onClose={onClose} title={title} description={subtitle} size={size}>
      {children}
    </Sheet>
  );
}
