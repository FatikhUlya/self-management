'use client';

// Forms the global Quick add opens in place.
import { todayISO } from '@/lib/date';
import type { QuickAddFormProps } from '@/components/quick-add/registry';
import { TaskSheet } from './TaskSheet';
import { NoteSheet } from './NoteSheet';

export function QuickAddTask({ open, onClose }: QuickAddFormProps) {
  return <TaskSheet open={open} onClose={onClose} defaults={{ due: todayISO() }} />;
}

export function QuickAddNote({ open, onClose }: QuickAddFormProps) {
  return <NoteSheet open={open} onClose={onClose} />;
}
