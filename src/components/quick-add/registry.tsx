'use client';

// What each "Quick add" choice opens. A form opens in place (2 taps from
// anywhere); an href is used until the module has its own sheet.
import type { ComponentType } from 'react';
import type { TranslationKey } from '@/lib/i18n/id';
import { TransactionSheet } from '@/components/finance/TransactionSheet';
import { MealSheet } from '@/components/health/MealSheet';
import { QuickAddTask, QuickAddNote } from '@/components/tasks/QuickAddForms';

export type QuickAddKind = 'task' | 'transaction' | 'journal' | 'note' | 'meal';

export interface QuickAddFormProps {
  open: boolean;
  onClose: () => void;
}

export interface QuickAddEntry {
  kind: QuickAddKind;
  labelKey: TranslationKey;
  hintKey: TranslationKey;
  icon: string;
  form?: ComponentType<QuickAddFormProps>;
  href?: string;
}

export const QUICK_ADD: QuickAddEntry[] = [
  { kind: 'task', labelKey: 'qa_task', hintKey: 'qa_task_hint', icon: 'checkSquare', form: QuickAddTask },
  { kind: 'transaction', labelKey: 'qa_transaction', hintKey: 'qa_transaction_hint', icon: 'wallet', form: TransactionSheet },
  { kind: 'journal', labelKey: 'qa_journal', hintKey: 'qa_journal_hint', icon: 'journal', href: '/journal' },
  { kind: 'note', labelKey: 'qa_note', hintKey: 'qa_note_hint', icon: 'inbox', form: QuickAddNote },
  { kind: 'meal', labelKey: 'qa_meal', hintKey: 'qa_meal_hint', icon: 'utensils', form: MealSheet },
];
